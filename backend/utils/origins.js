const getAllowedOrigins = () => {
  const raw = [
    process.env.CORS_ORIGIN || "http://localhost:5173",
    process.env.FRONTEND_URL || "",
    process.env.RENDER_EXTERNAL_URL || ""
  ]
    .join(",")
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean);

  return [...new Set(raw)];
};

module.exports = { getAllowedOrigins };
