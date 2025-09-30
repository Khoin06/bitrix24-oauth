const sqlite3 = require('sqlite3').verbose();
const path = require('path');

console.log('🔍 Checking SQLite Database...\n');

const dbPath = path.join(__dirname, 'oauth-tokens.sqlite');

// Kiểm tra file có tồn tại không
const fs = require('fs');
if (!fs.existsSync(dbPath)) {
  console.log('❌ Database file not found:', dbPath);
  console.log('💡 Make sure OAuth installation was successful');
  process.exit(1);
}

console.log('✅ Database file exists:', dbPath);

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.log('❌ Error opening database:', err.message);
    return;
  }
  console.log('✅ Connected to SQLite database');
});

// Kiểm tra tables
db.all("SELECT name FROM sqlite_master WHERE type='table'", (err, tables) => {
  if (err) {
    console.log('❌ Error reading tables:', err.message);
    db.close();
    return;
  }
  
  console.log('\n📋 Tables found:');
  tables.forEach(table => {
    console.log('   -', table.name);
  });
  
  // Xem dữ liệu trong bảng token
  db.all("SELECT * FROM token", (err, rows) => {
    if (err) {
      console.log('❌ Error reading token table:', err.message);
      db.close();
      return;
    }
    
    console.log('\n🔑 Token Data:');
    if (rows.length === 0) {
      console.log('   No tokens found in database');
      console.log('💡 You need to install the app first via OAuth');
    } else {
      console.log(`   Found ${rows.length} token(s):`);
      rows.forEach((row, index) => {
        console.log(`\n   Token #${index + 1}:`);
        console.log('     ID:', row.id);
        console.log('     Domain:', row.domain);
        console.log('     Access Token:', row.access_token ? '***' + row.access_token.slice(-10) : 'NULL');
        console.log('     Refresh Token:', row.refresh_token ? '***' + row.refresh_token.slice(-10) : 'NULL');
        console.log('     Expires In:', row.expires_in, 'seconds');
        console.log('     Expires At:', row.expires_at);
        console.log('     Created At:', row.created_at);
        console.log('     Updated At:', row.updated_at);
        
        // Kiểm tra token còn hiệu lực không
        const now = new Date();
        const expiresAt = new Date(row.expires_at);
        const isValid = expiresAt > now;
        const minutesLeft = Math.round((expiresAt - now) / (1000 * 60));
        
        console.log('     Status:', isValid ? `✅ VALID (${minutesLeft} minutes left)` : '❌ EXPIRED');
      });
    }
    
    db.close((err) => {
      if (err) {
        console.log('❌ Error closing database:', err.message);
      } else {
        console.log('\n✅ Database connection closed');
      }
    });
  });
});