/**
 * src/api/config.ts —— 客户端 API 配置。
 *
 * 只暴露 Base URL，不暴露 DeepSeek Key。
 * Key 只存在于 server/.env。
 */

const DEV_BASE_URL = 'http://192.168.5.8:3001';
const PROD_BASE_URL = 'https://your-production-server.com';

export const API_BASE_URL = __DEV__ ? DEV_BASE_URL : PROD_BASE_URL;
