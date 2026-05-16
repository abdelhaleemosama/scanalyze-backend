import { registerAs } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { DataSource, DataSourceOptions } from 'typeorm';
import * as neon from '@neondatabase/serverless';
import { config as dotenvConfig } from 'dotenv';

dotenvConfig({ path: '.env' });

/**
 * Parse database configuration from environment variables
 * Supports both individual parameters and DATABASE_URL connection string (for Neon)
 */
function getDatabaseConfig() {
  // Check if DATABASE_URL is provided (Neon format)
  const databaseUrl = process.env.DATABASE_URL;
  
  if (databaseUrl) {
    // Parse connection string
    const url = new URL(databaseUrl);
    return {
      host: url.hostname,
      port: parseInt(url.port || '5432', 10),
      username: url.username,
      password: url.password,
      database: url.pathname.slice(1), // Remove leading slash
      ssl: url.searchParams.get('sslmode') === 'require' || 
           url.searchParams.get('ssl') === 'true' ||
           process.env.DB_SSL === 'true',
    };
  }
  
  // Use individual parameters
  return {
    host: process.env.DB_HOST || process.env.DATABASE_HOST || 'localhost',
    port: parseInt(
      process.env.DB_PORT || process.env.DATABASE_PORT || '5432',
      10,
    ),
    username: process.env.DB_USERNAME || process.env.DATABASE_USER || 'scanalyze',
    password: process.env.DB_PASSWORD || process.env.DATABASE_PASSWORD || 'scanalyze_password',
    database: process.env.DB_NAME || process.env.DATABASE_NAME || 'scanalyze_db',
    ssl: process.env.DB_SSL === 'true',
  };
}

export const databaseConfig = registerAs(
  'database',
  (): TypeOrmModuleOptions => {
    const config = getDatabaseConfig();
    
    return {
      type: 'postgres',
      driver: neon,
      host: config.host,
      port: config.port,
      username: config.username,
      password: config.password,
      database: config.database,
      entities: [__dirname + '/../**/*.entity{.ts,.js}'],
      synchronize: process.env.DB_SYNCHRONIZE === 'true',
      logging: process.env.DB_LOGGING === 'true',
      ssl: config.ssl ? { rejectUnauthorized: false } : false,
    };
  },
);

export const dataSourceOptions: DataSourceOptions = (() => {
  const config = getDatabaseConfig();
  
  return {
    type: 'postgres',
    host: config.host,
    port: config.port,
    username: config.username,
    password: config.password,
    database: config.database,
    entities: [__dirname + '/../**/*.entity{.ts,.js}'],
    migrations: [__dirname + '/../database/migrations/*{.ts,.js}'],
    synchronize: false,
    ssl: config.ssl ? { rejectUnauthorized: false } : false,
  };
})();

const dataSource = new DataSource(dataSourceOptions);
export default dataSource;
