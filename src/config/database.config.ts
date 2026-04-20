import { registerAs } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { DataSource, DataSourceOptions } from 'typeorm';

export const databaseConfig = registerAs(
  'database',
  (): TypeOrmModuleOptions => ({
    type: 'postgres',
    host: process.env.DB_HOST || process.env.DATABASE_HOST || 'localhost',
    port: parseInt(
      process.env.DB_PORT || process.env.DATABASE_PORT || '5432',
      10,
    ),
    username:
      process.env.DB_USERNAME || process.env.DATABASE_USER || 'scanalyze',
    password:
      process.env.DB_PASSWORD || process.env.DATABASE_PASSWORD || 'scanalyze_password',
    database: process.env.DB_NAME || process.env.DATABASE_NAME || 'scanalyze_db',
    entities: [__dirname + '/../**/*.entity{.ts,.js}'],
    synchronize: process.env.DB_SYNCHRONIZE === 'true',
    logging: process.env.DB_LOGGING === 'true',
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
  }),
);

export const dataSourceOptions: DataSourceOptions = {
  type: 'postgres',
  host: process.env.DB_HOST || process.env.DATABASE_HOST || 'localhost',
  port: parseInt(
    process.env.DB_PORT || process.env.DATABASE_PORT || '5432',
    10,
  ),
  username: process.env.DB_USERNAME || process.env.DATABASE_USER || 'scanalyze',
  password:
    process.env.DB_PASSWORD || process.env.DATABASE_PASSWORD || 'scanalyze_password',
  database: process.env.DB_NAME || process.env.DATABASE_NAME || 'scanalyze_db',
  entities: [__dirname + '/../**/*.entity{.ts,.js}'],
  migrations: [__dirname + '/../database/migrations/*{.ts,.js}'],
  synchronize: false,
};

const dataSource = new DataSource(dataSourceOptions);
export default dataSource;
