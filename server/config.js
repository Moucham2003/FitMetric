function configuration(env = process.env, local = false) {
  const production = env.NODE_ENV === 'production';
  const port = Number(env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
  if (production && local) throw new Error('Local mode is disabled in production');
  if (production && !env.MONGODB_URI?.startsWith('mongodb+srv://')) {
    throw new Error('Production requires a MongoDB Atlas SRV connection string');
  }
  if (production && /[?&](?:ssl=false|tls=false|tlsInsecure=true|tlsAllowInvalid(?:Certificates|Hostnames)=true)(?:&|$)/i.test(env.MONGODB_URI)) {
    throw new Error('Atlas requires verified TLS');
  }
  return {
    port, host: production ? '0.0.0.0' : '127.0.0.1',
    uri: env.MONGODB_URI || 'mongodb://127.0.0.1:27017/fitmetric'
  };
}
module.exports = configuration;
