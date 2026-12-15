FROM golang:1.24-alpine AS build
WORKDIR /src
ENV GOTOOLCHAIN=local CGO_ENABLED=0
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN go build -trimpath -ldflags="-s -w" -o /out/pulse-api ./cmd/pulse-api \
 && go build -trimpath -ldflags="-s -w" -o /out/pulse-seed ./cmd/pulse-seed

FROM alpine:3.20
RUN apk add --no-cache tzdata && addgroup -S pulse && adduser -S -G pulse pulse
COPY --from=build /out/ /usr/local/bin/
USER pulse
ENV PULSE_ADDR=:8080
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=5 CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null || exit 1
CMD ["pulse-api"]
