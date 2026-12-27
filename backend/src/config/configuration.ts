export default () => {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    port: parseInt(process.env.PORT || '3000', 10),
    nodeEnv: process.env.NODE_ENV || 'development',
    frontendUrl: (
      process.env.FRONTEND_URL ||
      (isProd ? 'https://book.styleslot.in' : 'http://localhost:8085')
    ).replace(/\/+$/, ''),
    salonAdminUrl: (
      process.env.SALON_ADMIN_URL ||
      (isProd ? 'https://app.styleslot.in' : 'http://localhost:8082')
    ).replace(/\/+$/, ''),
    publicBookingUrl: (
      process.env.PUBLIC_BOOKING_URL ||
      process.env.FRONTEND_URL ||
      (isProd ? 'https://book.styleslot.in' : 'http://localhost:8085')
    ).replace(/\/+$/, ''),
    database: {
      url: process.env.DATABASE_URL || 'postgresql://trilokshivhare@localhost:5432/salon_saas?schema=public',
    },
    jwt: {
      secret: process.env.JWT_SECRET || 'salon-saas-super-secret-jwt-key-change-in-production-min32chars',
      expiresIn: process.env.JWT_EXPIRES_IN || '15m',
    },
    cors: {
      origins: (
        process.env.CORS_ORIGINS ||
        'https://styleslot.in,https://www.styleslot.in,https://app.styleslot.in,https://book.styleslot.in,https://super.styleslot.in,http://localhost:3000,http://localhost:8080,http://localhost:8081,http://localhost:8082,http://localhost:8085,http://localhost:5173'
      ).split(','),
    },
    whatsapp: {
      phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
      displayPhone: process.env.WHATSAPP_DISPLAY_PHONE || '',
      accessToken: process.env.WHATSAPP_ACCESS_TOKEN || '',
      verifyToken: process.env.WHATSAPP_VERIFY_TOKEN || 'salon_webhook_verify_token_mvp',
      wabaId: process.env.WHATSAPP_WABA_ID || '',
      metaAppId: process.env.META_APP_ID || '',
      webFlowEnabled: process.env.WHATSAPP_WEB_FLOW_ENABLED || 'false',
      webFlowBaseUrl: process.env.WHATSAPP_WEB_FLOW_BASE_URL || '',
      webFlowSecret: process.env.WHATSAPP_WEB_FLOW_SECRET || '',
    },
  };
};
