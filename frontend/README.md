# MedProcure Copilot

A React and Vite application using Microsoft Authentication Library (MSAL). After sign-in, it displays the MedProcure Copilot navigation and chat shell.

## 1. Configure the application registration

In Microsoft Entra admin center, open your app registration and:

- Add a **Single-page application (SPA)** platform.
- Add this redirect URI for local development: `http://localhost:5173`
- Ensure the app registration supports the account types you need.
- The sample requests `User.Read` as a delegated Microsoft Graph scope.

## 2. Configure environment variables

Copy `.env.example` to `.env` and replace the placeholders:

```env
VITE_MSAL_CLIENT_ID=your-application-client-id
VITE_MSAL_TENANT_ID=your-tenant-id
VITE_MSAL_REDIRECT_URI=http://localhost:5173
```

Do not commit real environment-specific values to source control.

## 3. Install and run

```bash
npm install
npm run dev
```

Open `http://localhost:5173`.

## 4. Build

```bash
npm run build
```

The production build is generated in the `dist` directory.

## 5. Use React Bits in VS Code

The workspace includes the React Bits registry and shadcn MCP configuration. Open this folder in VS Code, enable the `shadcn` MCP server for Copilot if prompted, then restart the chat session. If workspace MCP configuration is unavailable, enable `chat.mcp.workspaceRootConfig.enabled` in VS Code settings.

Ask Copilot to add a component, for example:

```text
Add the React Bits SplitText component using the JavaScript + CSS version.
```

Or install one from the terminal:

```bash
npx shadcn@latest add @react-bits/SplitText-JS-CSS
```

React Bits components are added as editable source files. Some components may require additional npm packages; install the dependencies listed by the component when prompted.

## Chat

- The frontend posts chat messages to `POST /api/chat` on `http://127.0.0.1:8000` by default.
- Set `VITE_API_BASE_URL` in the frontend environment to use a different backend base URL.
- A new conversation sends an empty `session_id`; replies provide the session ID used for later messages in that conversation.
- Chat history is stored in the browser's local storage and is available again after reload on the same browser.
- Product cards show supplier/pricing details, an **Add to Compare** action, and a favourite control.

## Notes

- Authentication uses redirect-based sign-in and sign-out.
- Workspace pages other than chat remain navigation placeholders.
- For deployment, add the deployed application URL as another SPA redirect URI in the app registration and set `VITE_MSAL_REDIRECT_URI` accordingly.
