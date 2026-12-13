export default () => ({
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrl: (process.env.FRONTEND_URL || 'http://localhost:8080').replace(/\/+$/, ''),
  database: {
    url: process.env.DATABASE_URL || 'postgresql://trilokshivhare@localhost:5432/salon_saas?schema=public',
  },
  jwt: {
    secret: process.env.JWT_SECRET || 'salon-saas-super-secret-jwt-key-change-in-production-min32chars',
    expiresIn: process.env.JWT_EXPIRES_IN || '60d',
  },
  cors: {
    origins: (process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:8080,http://localhost:5173').split(','),
  },
  whatsapp: {
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
    displayPhone: process.env.WHATSAPP_DISPLAY_PHONE || '',
    accessToken: process.env.WHATSAPP_ACCESS_TOKEN || '',
    verifyToken: process.env.WHATSAPP_VERIFY_TOKEN || 'salon_webhook_verify_token_mvp',
    wabaId: process.env.WHATSAPP_WABA_ID || '',
    metaAppId: process.env.META_APP_ID || '',
    metaAppSecret: process.env.META_APP_SECRET || '',
    flowId: process.env.WHATSAPP_FLOW_ID || '',
    flowMode: (process.env.WHATSAPP_FLOW_MODE || 'draft').toLowerCase() === 'published' ? 'published' : 'draft',
    flowPrivateKey: process.env.WHATSAPP_FLOW_PRIVATE_KEY || '',
    flowTokenSecret: process.env.WHATSAPP_FLOW_TOKEN_SECRET || '',
  },
});
