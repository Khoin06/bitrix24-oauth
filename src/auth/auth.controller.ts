import { Controller, Get, Query, Logger, Res, Req } from '@nestjs/common';
import type { Response, Request } from 'express';
import { BitrixService } from '../bitrix/bitrix.service';
import { ConfigService } from '@nestjs/config';

@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(private readonly bitrixService: BitrixService, private readonly configService: ConfigService,) {}

  @Get('install')
  async handleInstall(
    @Query('code') code: string,
    @Query('domain') domain: string,
    @Query('member_id') memberId: string,
    @Query('state') state: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
  this.logger.log('=== BITRIX24 INSTALLATION REQUEST ===');
  this.logger.log('Full URL:', req.url);
  this.logger.log('Query parameters:', req.query);
  this.logger.log('Headers:', {
    'user-agent': req.headers['user-agent'],
    'referer': req.headers['referer']
  });  
  this.logger.log('All possible parameter sources:', {
    code_from_query: code,
    domain_from_query: domain,
    member_id_from_query: memberId,
    state_from_query: state,
    full_query_object: req.query
  });

    try {
      // Kiểm tra các cách khác nhau Bitrix24 có thể gửi parameters
 const authCode = code || (req.query.code as string) || (req.query.auth_code as string);
    const bitrixDomain = domain || (req.query.domain as string) || (req.query.bitrix_domain as string);

    this.logger.log('Extracted parameters after processing:', { 
      authCode: authCode ? 'PRESENT: ' + authCode.substring(0, 10) + '...' : 'MISSING', 
      bitrixDomain: bitrixDomain ? 'PRESENT: ' + bitrixDomain : 'MISSING' 
    });

      if (!authCode || !bitrixDomain) {
        // Log tất cả query parameters để debug
        this.logger.error('Missing required parameters. All query params:', req.query);
        
        // Trả về trang HTML thông báo lỗi
  // Hiển thị trang debug chi tiết
      const debugHtml = `
      <html>
        <head><title>Debug - Missing Parameters</title></head>
        <body style="font-family: Arial, sans-serif; padding: 20px;">
          <h1 style="color: orange;">⚠️ Debug: Missing OAuth Parameters</h1>
          
          <h2>Request Details:</h2>
          <pre>${JSON.stringify({
            url: req.url,
            query_params: req.query,
            headers: {
              'user-agent': req.headers['user-agent'],
              'referer': req.headers['referer']
            },
            timestamp: new Date().toISOString()
          }, null, 2)}</pre>

          <h2>Possible Issues:</h2>
          <ol>
            <li><strong>Redirect URL mismatch</strong> in Bitrix24 application settings</li>
            <li><strong>Application not properly configured</strong> in Bitrix24</li>
            <li><strong>OAuth flow interrupted</strong> by Bitrix24</li>
          </ol>

          <h2>Immediate Actions:</h2>
          <ol>
            <li>Check Redirect URL in Bitrix24 application settings</li>
            <li>Ensure Redirect URL is exactly: <code>https://eleonor-instable-antagonistically.ngrok-free.dev/auth/install</code></li>
            <li>Verify application has proper permissions (crm, user)</li>
            <li>Try reinstalling the application</li>
          </ol>

          <h2>Test Links:</h2>
          <ul>
            <li><a href="/auth/debug-config">Check Configuration</a></li>
            <li><a href="/auth/test-setup">Test Setup Again</a></li>
            <li><a href="https://b24-a0uawb.bitrix24.vn/oauth/authorize/?client_id=local.68da391d22a821.45847524">Retry Installation</a></li>
          </ul>
        </body>
      </html>
      `;
      
      res.send(debugHtml);
      return;
      }

      this.logger.log(`Starting OAuth flow for domain: ${bitrixDomain}`);

      // Exchange code for token
        const tokenData = await this.bitrixService.exchangeCodeForToken(authCode, bitrixDomain);
      
      // Test API connection
      const testResult = await this.bitrixService.testConnection();
      
      // Get token info
      const tokenInfo = await this.bitrixService.getTokenInfo(bitrixDomain);

      this.logger.log('Installation completed successfully');
      this.logger.log(`Contacts count: ${testResult.contactsCount}`);
      this.logger.log(`Token expires in: ${tokenInfo.minutes_until_expiry} minutes`);

      // Hiển thị trang thành công
      res.send(`
        <html>
          <head><title>Installation Successful</title></head>
          <body style="font-family: Arial, sans-serif; padding: 20px;">
            <h1 style="color: green;">✅ Installation Successful</h1>
            <p>Your application has been successfully installed on <strong>${bitrixDomain}</strong></p>
            
            <h3>Installation Details:</h3>
            <ul>
              <li>Domain: ${bitrixDomain}</li>
              <li>Contacts accessible: ${testResult.contactsCount}</li>
              <li>Token expires in: ${tokenInfo.minutes_until_expiry} minutes</li>
              <li>Installation time: ${new Date().toLocaleString()}</li>
            </ul>

            <h3>Next Steps:</h3>
            <ol>
              <li><a href="/auth/test-connection?domain=${bitrixDomain}" target="_blank">Test Connection</a></li>
              <li><a href="/auth/token-info?domain=${bitrixDomain}" target="_blank">View Token Info</a></li>
              <li>Return to Bitrix24 to start using the application</li>
            </ol>

            <hr>
            <p><small>Application installed successfully at ${new Date().toLocaleString()}</small></p>
          </body>
        </html>
      `);
      
    } catch (error) {
      this.logger.error('Installation failed:', error);
      
      // Hiển thị trang lỗi chi tiết
      res.send(`
        <html>
          <head><title>Installation Failed</title></head>
          <body style="font-family: Arial, sans-serif; padding: 20px;">
            <h1 style="color: red;">❌ Installation Failed</h1>
            <p><strong>Error:</strong> ${error.message}</p>
            
            <h3>Debug Information:</h3>
            <pre>${JSON.stringify({
              query: req.query,
              url: req.url,
              timestamp: new Date().toISOString()
            }, null, 2)}</pre>

            <h3>Troubleshooting:</h3>
            <ul>
              <li>Ensure your Bitrix24 application is properly configured</li>
              <li>Check that the Redirect URL matches exactly in Bitrix24</li>
              <li>Verify your CLIENT_ID and CLIENT_SECRET in .env file</li>
              <li>Contact application administrator for support</li>
            </ul>

            <p><a href="/">Return to Home</a></p>
          </body>
        </html>
      `);
    }
  }

  @Get('test-connection')
  async testConnection(@Query('domain') domain: string) {
    if (!domain) {
      return { 
        success: false, 
        error: 'Domain parameter is required',
        example: 'Add ?domain=your-company.bitrix24.com to URL' 
      };
    }

    try {
      // Verify token exists and is valid
      const token = await this.bitrixService.getValidToken(domain);
      
      // Test API call
      const result = await this.bitrixService.testConnection();
      
      return {
        success: true,
        domain: domain,
        token_valid: true,
        ...result,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        domain: domain,
        timestamp: new Date().toISOString(),
      };
    }
  }

  @Get('token-info')
  async getTokenInfo(@Query('domain') domain: string) {
    if (!domain) {
      return { 
        error: 'Domain parameter is required',
        example: 'Add ?domain=your-company.bitrix24.com to URL'
      };
    }

    try {
      const tokenInfo = await this.bitrixService.getTokenInfo(domain);
      
      if (!tokenInfo) {
        return { 
          success: false,
          error: 'No token found for domain: ' + domain,
          suggestion: 'Please install the application first'
        };
      }

      return {
        success: true,
        token_info: tokenInfo,
        domain: domain,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        domain: domain,
        timestamp: new Date().toISOString(),
      };
    }
  }

  // Thêm endpoint root để test cơ bản
  @Get()
  async home() {
    return {
      message: 'Bitrix24 OAuth Integration API',
      endpoints: {
        install: '/auth/install?code=CODE&domain=DOMAIN',
        test_connection: '/auth/test-connection?domain=YOUR_DOMAIN',
        token_info: '/auth/token-info?domain=YOUR_DOMAIN',
        debug_config: '/auth/debug-config',
        env_raw: '/auth/env-raw',
        check_db: '/auth/check-db',
        test_setup: '/auth/test-setup'
      },
      timestamp: new Date().toISOString(),
    };
  }
 @Get('debug-config')
  async debugConfig(@Res() res: Response) {
    const clientId = this.configService.get('CLIENT_ID');
    const clientSecret = this.configService.get('CLIENT_SECRET');
    const domain = this.configService.get('BITRIX24_DOMAIN');
    
    // Mask sensitive information for display
    const maskedClientId = clientId ? `${clientId.substring(0, 10)}...${clientId.substring(clientId.length - 4)}` : 'MISSING';
    const maskedClientSecret = clientSecret ? `***${clientSecret.substring(clientSecret.length - 4)}` : 'MISSING';
    
    const config = {
      CLIENT_ID: {
        value: maskedClientId,
        valid: clientId && !clientId.includes('your-') && clientId.startsWith('local.')
      },
      CLIENT_SECRET: {
        value: maskedClientSecret,
        valid: clientSecret && !clientSecret.includes('your-') && clientSecret.length > 10
      },
      BITRIX24_DOMAIN: {
        value: domain || 'MISSING',
        valid: domain && !domain.includes('your-company')
      },
      NGROK_URL: 'https://eleonor-instable-antagonistically.ngrok-free.dev',
      TIMESTAMP: new Date().toISOString()
    };

    const html = `
    <html>
      <head>
        <title>Debug Configuration</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 20px; max-width: 800px; margin: 0 auto; }
          table { border-collapse: collapse; width: 100%; margin: 20px 0; }
          th, td { border: 1px solid #ddd; padding: 12px; text-align: left; }
          th { background-color: #f5f5f5; }
          .valid { color: green; }
          .invalid { color: red; }
          .code { background: #f5f5f5; padding: 10px; border-radius: 5px; font-family: monospace; }
        </style>
      </head>
      <body>
        <h1>🔧 Debug Configuration</h1>
        
        <h2>Environment Variables</h2>
        <table>
          <tr>
            <th>Variable</th>
            <th>Status</th>
            <th>Value</th>
            <th>Validation</th>
          </tr>
          <tr>
            <td>CLIENT_ID</td>
            <td>${config.CLIENT_ID.valid ? '✅ VALID' : '❌ INVALID'}</td>
            <td>${config.CLIENT_ID.value}</td>
            <td>${config.CLIENT_ID.valid ? 'Format OK' : 'Should start with "local." and not contain "your-"'}</td>
          </tr>
          <tr>
            <td>CLIENT_SECRET</td>
            <td>${config.CLIENT_SECRET.valid ? '✅ VALID' : '❌ INVALID'}</td>
            <td>${config.CLIENT_SECRET.value}</td>
            <td>${config.CLIENT_SECRET.valid ? 'Length OK' : 'Should be 32+ characters'}</td>
          </tr>
          <tr>
            <td>BITRIX24_DOMAIN</td>
            <td>${config.BITRIX24_DOMAIN.valid ? '✅ VALID' : '❌ INVALID'}</td>
            <td>${config.BITRIX24_DOMAIN.value}</td>
            <td>${config.BITRIX24_DOMAIN.valid ? 'Domain OK' : 'Should be your actual Bitrix24 domain'}</td>
          </tr>
        </table>

        <h2>Bitrix24 Application Setup</h2>
        <p><strong>Redirect URL must be exactly:</strong></p>
        <div class="code">${config.NGROK_URL}/auth/install</div>

        <h2>Your Install URL</h2>
        ${config.CLIENT_ID.valid && config.BITRIX24_DOMAIN.valid ? `
          <p>Click below to test installation:</p>
          <div class="code">
            <a href="https://${config.BITRIX24_DOMAIN.value}/oauth/authorize/?client_id=${clientId}" target="_blank">
              https://${config.BITRIX24_DOMAIN.value}/oauth/authorize/?client_id=${clientId}
            </a>
          </div>
        ` : '<p>❌ Cannot generate install URL - fix configuration above</p>'}

        <h2>Test Endpoints</h2>
        <ul>
          <li><a href="/auth/env-raw">View Raw Environment Variables</a></li>
          <li><a href="/auth/check-db">Check Database</a></li>
          <li><a href="/auth/test-setup">Test Setup</a></li>
        </ul>

        <h2>Common 403 Solutions</h2>
        <ol>
          <li><strong>CLIENT_ID/CLIENT_SECRET mismatch</strong> - Get new ones from Bitrix24</li>
          <li><strong>Redirect URL mismatch</strong> - Must match exactly in Bitrix24 app settings</li>
          <li><strong>Domain incorrect</strong> - Use your actual Bitrix24 domain</li>
          <li><strong>Code expired</strong> - OAuth codes are one-time use</li>
        </ol>

        <hr>
        <p><small>Generated at: ${config.TIMESTAMP}</small></p>
      </body>
    </html>
    `;

    res.send(html);
  }

  @Get('env-raw')
  async envRaw(@Res() res: Response) {
    const clientId = this.configService.get('CLIENT_ID');
    const clientSecret = this.configService.get('CLIENT_SECRET');
    const domain = this.configService.get('BITRIX24_DOMAIN');

    res.json({
      CLIENT_ID: clientId ? `${clientId.substring(0, 8)}...${clientId.substring(clientId.length - 4)}` : 'MISSING',
      CLIENT_SECRET: clientSecret ? `***${clientSecret.substring(clientSecret.length - 4)}` : 'MISSING',
      BITRIX24_DOMAIN: domain || 'MISSING',
      NODE_ENV: process.env.NODE_ENV,
      PORT: process.env.PORT,
      timestamp: new Date().toISOString(),
      checks: {
        hasClientId: !!clientId,
        hasClientSecret: !!clientSecret,
        hasDomain: !!domain,
        clientIdValid: clientId && clientId.startsWith('local.'),
        domainValid: domain && !domain.includes('your-company')
      }
    });
  }

  @Get('check-db')
  async checkDb(@Res() res: Response) {
    try {
      // This will check if database is accessible
      const testDomain = this.configService.get('BITRIX24_DOMAIN') || 'test-domain.bitrix24.com';
      const tokenInfo = await this.bitrixService.getTokenInfo(testDomain);
      
      res.json({
        database: 'SQLite is accessible',
        token_table: tokenInfo ? 'Has existing tokens' : 'No tokens found',
        test_domain: testDomain,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      res.json({
        database: 'SQLite error',
        error: error.message,
        timestamp: new Date().toISOString()
      });
    }
  }

  @Get('test-setup')
  async testSetup(@Res() res: Response) {
    const clientId = this.configService.get('CLIENT_ID');
    const domain = this.configService.get('BITRIX24_DOMAIN');

    if (!clientId || !domain) {
      res.send(`
        <html>
          <body style="font-family: Arial, sans-serif; padding: 20px;">
            <h1>❌ Missing Configuration</h1>
            <p>Please set CLIENT_ID and BITRIX24_DOMAIN in your .env file</p>
            <p><a href="/auth/debug-config">← Back to Debug</a></p>
          </body>
        </html>
      `);
      return;
    }

    const installUrl = `https://${domain}/oauth/authorize/?client_id=${clientId}`;
    
    const html = `
    <html>
      <head>
        <title>Test OAuth Setup</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 20px; max-width: 800px; margin: 0 auto; }
          .url-box { background: #f5f5f5; padding: 15px; border-radius: 5px; margin: 15px 0; }
          .step { margin: 20px 0; padding: 15px; background: #f9f9f9; border-radius: 5px; }
        </style>
      </head>
      <body>
        <h1>🧪 Test OAuth Setup</h1>
        
        <div class="url-box">
          <strong>Your Install URL:</strong><br>
          <a href="${installUrl}" target="_blank">${installUrl}</a>
        </div>
        
        <p>Click the link above to test the OAuth installation process.</p>
        
        <div class="step">
          <h3>📋 Expected Flow:</h3>
          <ol>
            <li>Click the install URL above</li>
            <li>Bitrix24 shows authorization page</li>
            <li>Click "Allow" to authorize the application</li>
            <li>Bitrix24 redirects back to your app with real OAuth code</li>
            <li>Your app exchanges code for access token</li>
            <li>Token is saved to database</li>
            <li>You see success page</li>
          </ol>
        </div>

        <div class="step">
          <h3>🔧 If you get 403 Error:</h3>
          <ul>
            <li><strong>Double-check CLIENT_ID and CLIENT_SECRET</strong> - Get them from Bitrix24 application settings</li>
            <li><strong>Verify Redirect URL</strong> - Must be exactly: <code>https://eleonor-instable-antagonistically.ngrok-free.dev/auth/install</code></li>
            <li><strong>Check permissions</strong> - Application needs CRM access</li>
            <li><strong>Domain verification</strong> - Ensure BITRIX24_DOMAIN matches your actual Bitrix24</li>
          </ul>
        </div>

        <div class="step">
          <h3>🚨 Immediate Actions:</h3>
          <ol>
            <li>Visit <a href="/auth/debug-config">Debug Config</a> to verify settings</li>
            <li>Check Bitrix24 application settings match exactly</li>
            <li>Ensure .env file has actual values (not examples)</li>
            <li>Try creating a new Bitrix24 application if issues persist</li>
          </ol>
        </div>

        <p><a href="/auth/debug-config">← Back to Debug Configuration</a></p>
      </body>
    </html>
    `;

    res.send(html);
  }

}