# Web de Yvo para la demo: se compila con Vite y la sirve nginx.
FROM public.ecr.aws/docker/library/node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# VITE_* se queda dentro del paquete público: aquí nunca van claves secretas.
ARG VITE_API_URL=http://localhost:3000
ARG VITE_USE_MOCKS=false
# web/.env no entra a la imagen (.dockerignore): la llave del navegador y el Map ID llegan como build args.
# Son públicas por diseño y se limitan por dominio en Google Cloud. Vacías, el mapa es el abierto (OpenStreetMap).
ARG VITE_GOOGLE_MAPS_API_KEY=
ARG VITE_GOOGLE_MAPS_MAP_ID=
# true cuando docs/maps/estilo-marca.json ya está asociado al Map ID; mientras tanto la web tiñe el mapa.
ARG VITE_GOOGLE_MAPS_ESTILO_LISTO=false
ENV VITE_API_URL=$VITE_API_URL \
    VITE_USE_MOCKS=$VITE_USE_MOCKS \
    VITE_GOOGLE_MAPS_API_KEY=$VITE_GOOGLE_MAPS_API_KEY \
    VITE_GOOGLE_MAPS_MAP_ID=$VITE_GOOGLE_MAPS_MAP_ID \
    VITE_GOOGLE_MAPS_ESTILO_LISTO=$VITE_GOOGLE_MAPS_ESTILO_LISTO
RUN npm run build

FROM public.ecr.aws/docker/library/nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
