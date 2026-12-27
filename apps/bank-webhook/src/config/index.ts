// readonly env variables from .env file
import 'dotenv/config';

const _config = {
  WEBHOOK_SECRET: process.env.WEBHOOK_SECRET ?? '',
};

const config = Object.freeze(_config);
export default config;
