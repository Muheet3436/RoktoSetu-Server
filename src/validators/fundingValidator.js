function validateCheckoutBody(body = {}) {
  const amount = Number(body?.amount);
  if (!Number.isFinite(amount) || amount < 1 || amount > 10000 || !Number.isInteger(amount)) {
    return { error: "Amount must be a whole number between 1 and 10000 USD." };
  }
  const returnTo = body?.returnTo === "/dashboard/funding" ? "/dashboard/funding" : "/funding";
  return { value: { amount, returnTo } };
}

function validateVerifySessionBody(body = {}) {
  const sessionId = body?.sessionId;
  if (!sessionId || typeof sessionId !== "string") return { error: "sessionId is required." };
  return { value: sessionId };
}

module.exports = { validateCheckoutBody, validateVerifySessionBody };
