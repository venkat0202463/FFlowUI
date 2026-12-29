# Stage 1: Build the React application
FROM public.ecr.aws/docker/library/node:20-alpine AS build
WORKDIR /app

# Copy package files and install dependencies
COPY package*.json ./
RUN npm ci

# Copy all source files
COPY . .

# Build-time environment variables for Vite (optional overrides for Frontend/.env)
ARG VITE_API_URL
ARG VITE_APP_URL
ARG VITE_ENCRYPTION_KEY

# Build the project; unset empty build args so Frontend/.env values are preserved
RUN if [ -z "$VITE_API_URL" ]; then unset VITE_API_URL; fi && \
    if [ -z "$VITE_APP_URL" ]; then unset VITE_APP_URL; fi && \
    if [ -z "$VITE_ENCRYPTION_KEY" ]; then unset VITE_ENCRYPTION_KEY; fi && \
    npm run build

# Stage 2: Serve the static files with Nginx
FROM public.ecr.aws/docker/library/nginx:stable-alpine
# Copy the build output to nginx document root
COPY --from=build /app/dist /usr/share/nginx/html
# Copy custom Nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
