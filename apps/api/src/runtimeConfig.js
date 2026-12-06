function isLocalMongoHost(hostname) {
  const host = hostname.toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host.endsWith(".local") || host.endsWith(".test");
}

export function readRuntimeConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || "development";
  if (!(["development", "production", "test"].includes(nodeEnv))) {
    throw new Error("NODE_ENV must be development, test, or production.");
  }
  const productionFeaturesRequested = nodeEnv === "production" && env.ENABLE_STUDENT_ACCOUNTS === "true";
  const productionFeatureErrors = [];
  const configuredWebOrigin = env.WEB_ORIGIN || (nodeEnv === "development" ? "http://127.0.0.1:5173" : "");
  let webOrigin = "";
  try {
    const parsedOrigin = new URL(configuredWebOrigin);
    if (parsedOrigin.origin !== configuredWebOrigin.replace(/\/$/, "") || parsedOrigin.pathname !== "/" || parsedOrigin.search || parsedOrigin.hash) {
      productionFeatureErrors.push("WEB_ORIGIN must contain an origin only, without a path or query string");
    }
    if (productionFeaturesRequested && parsedOrigin.protocol !== "https:") {
      productionFeatureErrors.push("WEB_ORIGIN must use HTTPS when production accounts are enabled");
    }
    webOrigin = parsedOrigin.origin;
  } catch {
    productionFeatureErrors.push("WEB_ORIGIN must be a valid absolute website origin");
  }

  const apiHost = env.API_HOST || (nodeEnv === "production" ? "0.0.0.0" : "127.0.0.1");
  if (productionFeaturesRequested && ["localhost", "127.0.0.1", "::1"].includes(apiHost.toLowerCase())) {
    productionFeatureErrors.push("API_HOST must be reachable by the production host, not loopback");
  }
  const port = Number(nodeEnv === "production" ? env.PORT || env.API_PORT || 4000 : env.API_PORT || env.PORT || 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Error("API_PORT must be a valid port number.");
  const trustProxyHops = Number(env.TRUST_PROXY_HOPS ?? 0);
  if (!Number.isInteger(trustProxyHops) || trustProxyHops < 0 || trustProxyHops > 5) {
    throw new Error("TRUST_PROXY_HOPS must be an integer from 0 to 5; set it to the verified proxy count for your host.");
  }

  if (productionFeaturesRequested) {
    if (!env.MONGODB_URI) productionFeatureErrors.push("MONGODB_URI is required");
    else {
      try {
        const mongoUri = new URL(env.MONGODB_URI);
        if (!["mongodb:", "mongodb+srv:"].includes(mongoUri.protocol)) productionFeatureErrors.push("MONGODB_URI must use mongodb:// or mongodb+srv://");
        if (mongoUri.protocol === "mongodb:" && !["true", "1"].includes(mongoUri.searchParams.get("tls")?.toLowerCase()) && !["true", "1"].includes(mongoUri.searchParams.get("ssl")?.toLowerCase())) {
          productionFeatureErrors.push("MONGODB_URI must enable TLS (use mongodb+srv:// or tls=true)");
        }
        if (isLocalMongoHost(mongoUri.hostname)) productionFeatureErrors.push("MONGODB_URI must point to remote managed storage, not localhost");
      } catch {
        productionFeatureErrors.push("MONGODB_URI must be a valid MongoDB connection string");
      }
    }
    if (!env.RESEND_API_KEY) productionFeatureErrors.push("RESEND_API_KEY is required for account verification");
    if (!env.RESEND_FROM_EMAIL || !env.RESEND_FROM_EMAIL.includes("@")) productionFeatureErrors.push("RESEND_FROM_EMAIL must be a verified sender address");
    if (productionFeatureErrors.length) throw new Error(`Production student features were requested but configuration is incomplete: ${productionFeatureErrors.join("; ")}.`);
  }

  return {
    nodeEnv,
    port,
    host: apiHost,
    trustProxyHops,
    webOrigin,
    studentFeaturesEnabled: env.NODE_ENV === "development" || productionFeaturesRequested,
  };
}
