import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import {
  getRequiredNumber,
  getRequiredString,
  parseOptionalBooleanConfig,
  parseBooleanConfig,
} from '../config/env';

// Database configuration for NestJS TypeORM. Uses environment variables
// configured in `.env` or `.env.test` to select the proper database.

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const nodeEnv = getRequiredString(config, 'NODE_ENV');
        const synchronize = parseBooleanConfig(
          getRequiredString(config, 'DATABASE_SYNCHRONIZE'),
          'DATABASE_SYNCHRONIZE',
        );
        const useSsl = parseOptionalBooleanConfig(
          config.get<string>('DATABASE_SSL'),
          'DATABASE_SSL',
        );

        if (nodeEnv === 'production' && synchronize) {
          throw new Error('DATABASE_SYNCHRONIZE must be false in production.');
        }

        const databaseUrl = config.get<string>('DATABASE_URL')?.trim();
        if (databaseUrl) {
          return {
            type: 'postgres' as const,
            url: databaseUrl,
            ssl: useSsl ? { rejectUnauthorized: false } : false,
            autoLoadEntities: true,
            synchronize,
          };
        }

        return {
          type: 'postgres' as const,
          host: getRequiredString(config, 'DATABASE_HOST'),
          port: getRequiredNumber(config, 'DATABASE_PORT'),
          username: getRequiredString(config, 'DATABASE_USER'),
          password: getRequiredString(config, 'DATABASE_PASSWORD'),
          database: getRequiredString(config, 'DATABASE_NAME'),
          ssl: useSsl ? { rejectUnauthorized: true } : false,
          autoLoadEntities: true,
          synchronize,
        };
      },
    }),
  ],
})
export class DatabaseModule {}
