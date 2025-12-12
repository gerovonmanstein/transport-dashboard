# Build Stage
FROM node:18-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# Production Stage
FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
# Default nginx config is usually fine for simple static sites, 
# but for SPA we often need to redirect 404 to index.html.
# We'll create a simple config if needed, but let's try default for now 
# and if routing fails we add a custom nginx.conf.
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
