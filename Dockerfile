# Stage 1: Build SME Site Visit PWA
FROM node:20-alpine AS builder
WORKDIR /app

ARG VITE_API_BASE=/api
ARG VITE_DEMO_MODE=true
ARG VITE_CRM_URL=http://localhost:8080/apply
ENV VITE_API_BASE=$VITE_API_BASE
ENV VITE_DEMO_MODE=$VITE_DEMO_MODE
ENV VITE_CRM_URL=$VITE_CRM_URL

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# Stage 2: Serve PWA via Nginx
FROM nginx:1.27-alpine AS runner
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
