FROM node:22-alpine AS web
WORKDIR /repo/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
COPY docs/ /repo/docs/
RUN npm run build

# The app is portable IL, so it is built on the host's architecture whatever the target is.
FROM --platform=$BUILDPLATFORM mcr.microsoft.com/dotnet/sdk:10.0-alpine AS api
WORKDIR /repo
COPY Directory.Build.props ./
COPY src/SunFinder.Api/SunFinder.Api.csproj src/SunFinder.Api/
RUN dotnet restore src/SunFinder.Api
COPY src/ src/
COPY --from=web /repo/src/SunFinder.Api/wwwroot/ src/SunFinder.Api/wwwroot/
RUN dotnet publish src/SunFinder.Api -c Release --no-restore -o /app -p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0-alpine
# InvariantGlobalization drops the language data, but Europe/Vienna still needs the time zone files.
RUN apk add --no-cache tzdata && mkdir /data && chown $APP_UID:$APP_UID /data
WORKDIR /app
COPY --from=api /app ./
ENV ASPNETCORE_HTTP_PORTS=8080 \
    Weather__DataDirectory=/data \
    DOTNET_EnableDiagnostics=0
USER $APP_UID
VOLUME /data
EXPOSE 8080
ENTRYPOINT ["dotnet", "SunFinder.Api.dll"]
