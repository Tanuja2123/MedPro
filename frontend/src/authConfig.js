const clientId = "0c6b3691-d37d-47e1-8042-0edbc6769ebc";
const tenantId = "e4d98dd2-9199-42e5-ba8b-da3e763ede2e";
const redirectUri = "http://localhost:5173/auth-callback";

export const msalConfig = {
  auth: {
    clientId,
    authority: `https://login.microsoftonline.com/${tenantId}`,
    redirectUri,
  },
  cache: {
    cacheLocation: "sessionStorage",
  },
};

export const loginRequest = {
  scopes: ["User.Read"],
};