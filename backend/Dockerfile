FROM public.ecr.aws/docker/library/golang:1.25-alpine AS builder

ENV GO111MODULE=on \
    CGO_ENABLED=1

# h3-go (geo) necesita cgo: sin compilador, go build falla con 'build constraints exclude all Go files'.
RUN apk add --no-cache build-base
WORKDIR /build

COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN go build --ldflags "-s -w -extldflags -static" -o main .

FROM public.ecr.aws/docker/library/alpine:3.22

RUN apk add --no-cache ca-certificates curl

WORKDIR /www

COPY --from=builder /build/main /www/main
COPY --from=builder /build/public/ /www/public/
COPY --from=builder /build/resources/ /www/resources/

EXPOSE 3000

ENTRYPOINT ["/www/main"]
