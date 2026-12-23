FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci
COPY . .
ARG VITE_METRIKA_ID=
ENV VITE_METRIKA_ID=$VITE_METRIKA_ID
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY vk.inc /etc/nginx/vk.inc
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
