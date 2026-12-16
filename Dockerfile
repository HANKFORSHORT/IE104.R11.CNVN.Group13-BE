FROM node:20-bookworm-slim

RUN apt-get update \
 && apt-get install -y curl socat ca-certificates iptables \
 && curl -fsSL https://tailscale.com/install.sh | sh \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
RUN chmod +x start.sh

CMD ["./start.sh"]
