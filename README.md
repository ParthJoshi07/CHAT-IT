# Chat IT

## Run locally

1. Install dependencies

```bash
npm run install-all
```

2. Start the app in development

```bash
npm run dev
```

3. Open the web app

- Frontend: http://localhost:5173/
- Backend API: http://localhost:5000/api/status

## Build for production

```bash
npm run build
```

## Deploy to Render

1. Push the repository to GitHub, GitLab, or Bitbucket.
2. Create a new Web Service on Render.
3. Set the root directory to the repository root.
4. Use:
   - Build Command: `npm run build`
   - Start Command: `npm run start`
5. Add these environment variables in Render:
   - `MONGODB_URI`
   - `JWT_SECRET`
   - `CLOUDINARY_CLOUD_NAME`
   - `CLOUDINARY_API_KEY`
   - `CLOUDINARY_API_SECRET`
6. Deploy.

## Notes

- The frontend and backend are served together from the same service.
- The app uses `server/dist` for built frontend files.
- If you get connection issues, make sure `MONGODB_URI` is valid and Render environment variables are set.
