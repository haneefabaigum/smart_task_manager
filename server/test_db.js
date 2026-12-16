const pool = require('./src/config/database');

async function testConnection() {
  try {
    console.log('DATABASE_URL loaded:', !!process.env.DATABASE_URL);

    const result = await pool.query('SELECT NOW() as now');
    console.log('Database connected successfully');
    console.log(result.rows[0]);
  } catch (error) {
    console.log('Database connection failed');
    console.log('Error code:', error.code);
    console.log(error.message);
  } finally {
    await pool.end();
  }
}

testConnection();