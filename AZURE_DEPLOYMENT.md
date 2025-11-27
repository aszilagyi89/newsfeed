# Azure Deployment Guide

This guide will help you deploy the News Aggregator app to Azure App Service.

## Prerequisites

- Azure account (free tier available)
- GitHub account (or Azure DevOps)
- Your OpenAI API key

## Step 1: Prepare Your Code

All configuration files have been created:
- ✅ `.deployment` - Azure deployment configuration
- ✅ `web.config` - IIS configuration (for Windows App Service)
- ✅ `startup.sh` - Startup script (for Linux App Service)
- ✅ Updated `package.json` with build scripts
- ✅ Updated `server.js` to serve static files
- ✅ Updated `vite.config.js` for production builds

## Step 2: Push to GitHub

1. Initialize git repository (if not already done):
   ```bash
   git init
   git add .
   git commit -m "Initial commit - ready for Azure deployment"
   ```

2. Create a GitHub repository and push:
   ```bash
   git remote add origin https://github.com/yourusername/newsfeed.git
   git branch -M main
   git push -u origin main
   ```

## Step 3: Create Azure App Service

### Option A: Azure Portal (Recommended)

1. Go to [Azure Portal](https://portal.azure.com)
2. Click **"Create a resource"**
3. Search for **"Web App"** and click **Create**
4. Fill in the form:
   - **Subscription**: Your subscription
   - **Resource Group**: Create new (e.g., `newsfeed-rg`)
   - **Name**: `newsfeed-app` (must be globally unique)
   - **Publish**: Code
   - **Runtime stack**: Node.js 20 LTS
   - **Operating System**: Linux (recommended) or Windows
   - **Region**: Choose closest to you
   - **App Service Plan**: 
     - **Free (F1)** for testing
     - **Basic B1** (~$13/month) for production
5. Click **"Review + create"** → **"Create"**

### Option B: Azure CLI

```bash
# Login to Azure
az login

# Create resource group
az group create --name newsfeed-rg --location eastus

# Create App Service plan (Free tier)
az appservice plan create --name newsfeed-plan --resource-group newsfeed-rg --sku FREE --is-linux

# Create web app
az webapp create --resource-group newsfeed-rg --plan newsfeed-plan --name newsfeed-app --runtime "NODE:20-lts"
```

## Step 4: Configure Deployment

1. In Azure Portal, go to your App Service
2. Navigate to **Deployment Center**
3. Configure:
   - **Source**: GitHub
   - **Organization**: Your GitHub username
   - **Repository**: newsfeed
   - **Branch**: main
   - **Build provider**: App Service build service
4. Click **"Save"**

Azure will automatically:
- Clone your repository
- Run `npm install` in root directory
- Run `npm run build` (which builds the frontend)
- Start the app with `npm start`

## Step 5: Configure Environment Variables

1. In Azure Portal, go to your App Service
2. Navigate to **Configuration** → **Application settings**
3. Click **"+ New application setting"** and add:
   - **Name**: `OPENAI_API_KEY`
   - **Value**: Your OpenAI API key
   - Click **OK**
4. Add another setting:
   - **Name**: `NODE_ENV`
   - **Value**: `production`
   - Click **OK**
5. Click **"Save"** at the top

### Using Azure CLI:

```bash
az webapp config appsettings set \
  --resource-group newsfeed-rg \
  --name newsfeed-app \
  --settings \
    OPENAI_API_KEY="your-openai-api-key" \
    NODE_ENV="production"
```

## Step 6: Enable Always On (Important for Cron Jobs)

1. In Azure Portal, go to your App Service
2. Navigate to **Configuration** → **General settings**
3. Enable **"Always On"** (prevents app from sleeping, needed for cron jobs)
4. Click **"Save"**

### Using Azure CLI:

```bash
az webapp config set \
  --resource-group newsfeed-rg \
  --name newsfeed-app \
  --always-on true
```

## Step 7: Verify Deployment

1. Wait for deployment to complete (check **Deployment Center** → **Logs**)
2. Visit your app: `https://newsfeed-app.azurewebsites.net`
3. Test the API: `https://newsfeed-app.azurewebsites.net/api/health`

## Troubleshooting

### Build Fails

- Check **Deployment Center** → **Logs** for errors
- Ensure `package.json` has correct build scripts
- Verify Node.js version (should be 20 LTS)

### App Not Starting

- Check **Log stream** in Azure Portal
- Verify environment variables are set correctly
- Check **Application Insights** for errors

### Cron Jobs Not Running

- Ensure **"Always On"** is enabled
- Free tier may have limitations
- Check logs for cron execution

### Frontend Not Loading

- Verify `frontend/dist` folder exists after build
- Check that static file serving is enabled in `server.js`
- Verify `NODE_ENV=production` is set

### API Routes Not Working

- Check CORS settings if accessing from different domain
- Verify API routes are defined before static file handler
- Check browser console for errors

## Monitoring

- **Application Insights**: Enable for detailed logging
- **Log stream**: Real-time logs in Azure Portal
- **Metrics**: Monitor CPU, memory, requests

## Cost Optimization

- **Free Tier**: Limited to 60 minutes CPU/day, 1 GB storage
- **Basic B1**: ~$13/month, suitable for production
- **Scale down** when not in use to save costs

## Next Steps

- Set up custom domain (optional)
- Enable HTTPS (automatic with Azure)
- Configure auto-scaling (for higher tiers)
- Set up staging slots for testing

## Support

- Azure Documentation: https://docs.microsoft.com/azure/app-service/
- Azure Status: https://status.azure.com/

