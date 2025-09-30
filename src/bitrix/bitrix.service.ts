import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Token } from '../database/token.entity';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class BitrixService {
  private readonly logger = new Logger(BitrixService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
    @InjectRepository(Token)
    private readonly tokenRepository: Repository<Token>,
  ) {}

 async exchangeCodeForToken(code: string, domain: string): Promise<any> {
  const clientId = this.configService.get<string>('CLIENT_ID');
  const clientSecret = this.configService.get<string>('CLIENT_SECRET');

  this.logger.log('=== OAuth TOKEN EXCHANGE START ===');
  this.logger.log(`Domain: ${domain}`);
  this.logger.log(`Client ID: ${clientId}`);
  this.logger.log(`Client Secret: ${clientSecret ? '***' + clientSecret.slice(-4) : 'MISSING'}`);
  this.logger.log(`Code: ${code ? code.substring(0, 10) + '...' : 'MISSING'}`);

  // Validate configuration
  if (!clientId || clientId.includes('your-')) {
    throw new Error('Invalid CLIENT_ID. Please update your .env file with actual values from Bitrix24');
  }

  if (!clientSecret || clientSecret.includes('your-')) {
    throw new Error('Invalid CLIENT_SECRET. Please update your .env file with actual values from Bitrix24');
  }

  if (!domain || domain.includes('your-company')) {
    throw new Error('Invalid BITRIX24_DOMAIN. Please update your .env file with your actual Bitrix24 domain');
  }

  try {
    const tokenUrl = `https://${domain}/oauth/token/`;
    
    this.logger.log(`Making token request to: ${tokenUrl}`);
    
    // Sử dụng URLSearchParams để đúng format
    const params = new URLSearchParams();
    params.append('grant_type', 'authorization_code');
    params.append('client_id', clientId);
    params.append('client_secret', clientSecret);
    params.append('code', code);

    const response = await firstValueFrom(
      this.httpService.post(
        tokenUrl, 
        params.toString(),
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': 'NestJS-Bitrix24-Integration/1.0'
          },
          timeout: 30000,
        }
      ),
    );

    this.logger.log('✅ Token exchange successful');
    const tokenData = response.data;
    await this.saveToken(domain, tokenData);
    
    return tokenData;

  } catch (error) {
    this.logger.error('❌ Token exchange failed');
    this.logger.error('Error status:', error.response?.status);
    this.logger.error('Error data:', JSON.stringify(error.response?.data, null, 2));
    this.logger.error('Error config:', {
      url: error.config?.url,
      method: error.config?.method,
      data: error.config?.data ? '***' : 'none'
    });

    if (error.response?.status === 403) {
      const errorDesc = error.response.data?.error_description;
      if (errorDesc?.includes('invalid client')) {
        throw new Error('Invalid CLIENT_ID or CLIENT_SECRET. Please check your Bitrix24 application settings.');
      } else if (errorDesc?.includes('redirect_uri')) {
        throw new Error('Redirect URL mismatch. Ensure Redirect URL in Bitrix24 matches: https://eleonor-instable-antagonistically.ngrok-free.dev/auth/install');
      } else {
        throw new Error(`OAuth 403 Forbidden: ${errorDesc || 'Check application configuration'}`);
      }
    }
    
    throw new Error(`OAuth Error: ${error.response?.data?.error_description || error.message}`);
  }
}

  async saveToken(domain: string, tokenData: any): Promise<void> {
    const expiresAt = new Date();
    expiresAt.setSeconds(expiresAt.getSeconds() + tokenData.expires_in);

    try {
      // Kiểm tra xem token đã tồn tại cho domain chưa
      const existingToken = await this.tokenRepository.findOne({ where: { domain } });
      
      if (existingToken) {
        // Update existing token
        await this.tokenRepository.update(existingToken.id, {
          access_token: tokenData.access_token,
          refresh_token: tokenData.refresh_token,
          expires_in: tokenData.expires_in,
          expires_at: expiresAt,
        });
        this.logger.log(`Updated token for domain: ${domain}`);
      } else {
        // Create new token
        const token = this.tokenRepository.create({
          domain,
          access_token: tokenData.access_token,
          refresh_token: tokenData.refresh_token,
          expires_in: tokenData.expires_in,
          expires_at: expiresAt,
        });

        await this.tokenRepository.save(token);
        this.logger.log(`Created new token for domain: ${domain}`);
      }
    } catch (error) {
      this.logger.error('Error saving token to database:', error);
      throw new Error('Failed to save token to database');
    }
  }

  async getValidToken(domain: string): Promise<string> {
    const token = await this.tokenRepository.findOne({ where: { domain } });
    
    if (!token) {
      throw new Error('No token found for domain: ' + domain);
    }

    // Kiểm tra nếu token sắp hết hạn (còn 5 phút)
    const now = new Date();
    const expiresAt = new Date(token.expires_at);
    const timeUntilExpiry = expiresAt.getTime() - now.getTime();

    this.logger.log(`Token expires in: ${Math.floor(timeUntilExpiry / 1000 / 60)} minutes`);

    if (timeUntilExpiry < 5 * 60 * 1000) {
      this.logger.log('Token is about to expire, refreshing...');
      await this.refreshToken(domain);
      const refreshedToken = await this.tokenRepository.findOne({ where: { domain } });
      
      // FIX: Kiểm tra refreshedToken không phải null
      if (!refreshedToken) {
        throw new Error('Failed to refresh token: refreshed token is null');
      }
      
      return refreshedToken.access_token;
    }

    return token.access_token;
  }

  async refreshToken(domain: string): Promise<void> {
    const token = await this.tokenRepository.findOne({ where: { domain } });
    
    if (!token) {
      throw new Error('No token found for refresh');
    }

    const clientId = this.configService.get<string>('CLIENT_ID');
    const clientSecret = this.configService.get<string>('CLIENT_SECRET');

    try {
      const response = await firstValueFrom(
        this.httpService.post(`https://${domain}/oauth/token/`, null, {
          params: {
            grant_type: 'refresh_token',
            client_id: clientId,
            client_secret: clientSecret,
            refresh_token: token.refresh_token,
          },
        }),
      );

      const tokenData = response.data;
      
      // Validate refresh response
      if (!tokenData.access_token) {
        throw new Error('Invalid token response during refresh');
      }

      await this.saveToken(domain, tokenData);
      this.logger.log('Token refreshed successfully');
      
    } catch (error) {
      this.logger.error('Error refreshing token:', {
        error: error.message,
        response: error.response?.data
      });
      
      // Nếu refresh token cũng hết hạn, cần re-authenticate
      if (error.response?.data?.error === 'invalid_grant') {
        throw new Error('Refresh token expired, please re-install the application');
      }
      
      throw new Error(`Failed to refresh token: ${error.response?.data?.error_description || error.message}`);
    }
  }

  async callBitrixAPI(method: string, payload: any = {}): Promise<any> {
    const domain = this.configService.get<string>('BITRIX24_DOMAIN');
    
    if (!domain) {
      throw new Error('BITRIX24_DOMAIN is not configured');
    }

    const accessToken = await this.getValidToken(domain);

    this.logger.log(`Calling Bitrix24 API: ${method}`);

    try {
      const response = await firstValueFrom(
        this.httpService.post(`https://${domain}/rest/${method}`, payload, {
          params: {
            auth: accessToken,
          },
          timeout: 30000, // 30 seconds timeout
          headers: {
            'Content-Type': 'application/json',
          },
        }),
      );

      this.logger.log(`Bitrix24 API ${method} call successful`);
      return response.data;
    } catch (error) {
      this.logger.error(`Error calling Bitrix API ${method}:`, {
        status: error.response?.status,
        data: error.response?.data,
        message: error.message
      });
      
      // Xử lý các lỗi phổ biến
      if (error.response?.status === 401) {
        // Token hết hạn, thử refresh lại
        this.logger.log('Token expired, attempting refresh...');
        await this.refreshToken(domain);
        return this.callBitrixAPI(method, payload);
      }
      
      if (error.code === 'ECONNABORTED') {
        throw new Error('Request timeout when calling Bitrix24 API');
      }
      
      if (error.response?.status >= 500) {
        throw new Error('Bitrix24 server error: ' + (error.response.data.error_description || 'Internal server error'));
      }
      
      // Lỗi từ Bitrix24 API
      if (error.response?.data?.error) {
        throw new Error(`Bitrix24 API error: ${error.response.data.error} - ${error.response.data.error_description}`);
      }
      
      throw new Error(`Bitrix24 API error: ${error.message}`);
    }
  }

 async testConnection(): Promise<any> {
  try {
    const result = await this.callBitrixAPI('crm.contact.list', {
      select: ['ID', 'NAME', 'EMAIL'],
      order: { DATE_CREATE: 'DESC' },
      start: 0,
    });
    
    return {
      success: true,
      contactsCount: result.result?.length || 0,
      total: result.total || 0,
      next: result.next || 0,
    };
  } catch (error) {
    this.logger.error('Test connection failed:', error.message);
    return {
      success: false,
      error: error.message,
      contactsCount: 0,
      total: 0,
    };
  }
}

  async getTokenInfo(domain: string): Promise<any> {
    if (!domain) {
      throw new Error('Domain is required');
    }

    const token = await this.tokenRepository.findOne({ where: { domain } });
    
    if (!token) {
      return null;
    }

    const now = new Date();
    const expiresAt = new Date(token.expires_at);
    const isExpired = expiresAt < now;
    const timeUntilExpiry = expiresAt.getTime() - now.getTime();
    const minutesUntilExpiry = Math.floor(timeUntilExpiry / (60 * 1000));

    return {
      domain: token.domain,
      expires_at: token.expires_at,
      is_expired: isExpired,
      minutes_until_expiry: minutesUntilExpiry > 0 ? minutesUntilExpiry : 0,
      created_at: token.created_at,
      updated_at: token.updated_at,
    };
  }

  // Helper method to get all tokens (for debugging)
  async getAllTokens(): Promise<Token[]> {
    return this.tokenRepository.find();
  }

  // Helper method to delete token (for testing)
  async deleteToken(domain: string): Promise<void> {
    await this.tokenRepository.delete({ domain });
    this.logger.log(`Deleted token for domain: ${domain}`);
  }
}