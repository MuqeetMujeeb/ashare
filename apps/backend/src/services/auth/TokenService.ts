import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import Redis from 'ioredis';
import type { JwtPayload, UserPlan } from '@ashare/types';
import { ACCESS_TOKEN_EXPIRY, REFRESH_TOKEN_EXPIRY_SECONDS } from '@ashare/constants';

let redis: Redis | null = null;

function getRedis(): Redis {
  if (!redis) {
    redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');
  }
  return redis;
}

export class TokenService {
  generateAccessToken(userId: string, email: string, name: string, plan: UserPlan, role?: string): string {
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      throw new Error('JWT_SECRET is not configured');
    }

    const tokenId = uuidv4();
    const payload: Omit<JwtPayload, 'iat' | 'exp'> = {
      sub: userId,
      email,
      name,
      plan,
      role,
      jti: tokenId,
    };

    return jwt.sign(payload, jwtSecret, {
      expiresIn: ACCESS_TOKEN_EXPIRY,
    });
  }

  async generateRefreshToken(userId: string): Promise<string> {
    const tokenId = uuidv4();
    const refreshSecret = process.env.JWT_REFRESH_SECRET;
    if (!refreshSecret) {
      throw new Error('JWT_REFRESH_SECRET is not configured');
    }

    const token = jwt.sign(
      { sub: userId, jti: tokenId, type: 'refresh' },
      refreshSecret,
      { expiresIn: REFRESH_TOKEN_EXPIRY_SECONDS },
    );

    const redisClient = getRedis();
    const key = `refresh:${userId}:${tokenId}`;
    await redisClient.set(key, '1', 'EX', REFRESH_TOKEN_EXPIRY_SECONDS);

    return token;
  }

  async verifyRefreshToken(token: string): Promise<{ userId: string; tokenId: string }> {
    const refreshSecret = process.env.JWT_REFRESH_SECRET;
    if (!refreshSecret) {
      throw new Error('JWT_REFRESH_SECRET is not configured');
    }

    const payload = jwt.verify(token, refreshSecret) as {
      sub: string;
      jti: string;
      type: string;
    };

    if (payload.type !== 'refresh') {
      throw new Error('Invalid token type');
    }

    const redisClient = getRedis();
    const key = `refresh:${payload.sub}:${payload.jti}`;
    const exists = await redisClient.exists(key);

    if (!exists) {
      throw new Error('Refresh token has been revoked');
    }

    return { userId: payload.sub, tokenId: payload.jti };
  }

  async revokeRefreshToken(userId: string, tokenId: string): Promise<void> {
    const redisClient = getRedis();
    const key = `refresh:${userId}:${tokenId}`;
    await redisClient.del(key);
  }

  async revokeAllRefreshTokens(userId: string): Promise<void> {
    const redisClient = getRedis();
    const pattern = `refresh:${userId}:*`;
    const keys = await redisClient.keys(pattern);
    if (keys.length > 0) {
      await redisClient.del(...keys);
    }
  }

  async rotateRefreshToken(
    oldToken: string,
    userId: string,
    email: string,
    name: string,
    plan: UserPlan,
    role?: string,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const { tokenId: oldTokenId } = await this.verifyRefreshToken(oldToken);
    await this.revokeRefreshToken(userId, oldTokenId);

    const accessToken = this.generateAccessToken(userId, email, name, plan, role);
    const refreshToken = await this.generateRefreshToken(userId);

    return { accessToken, refreshToken };
  }
}

export const tokenService = new TokenService();
