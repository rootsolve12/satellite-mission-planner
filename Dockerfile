# Multi-stage build: Node frontend, Maven backend, compact Java runtime.
FROM node:22-alpine AS frontend
WORKDIR /workspace/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm test && npm run build

FROM maven:3.9-eclipse-temurin-17 AS backend
WORKDIR /workspace
COPY pom.xml ./
COPY src/ ./src/
COPY --from=frontend /workspace/frontend/dist/ ./src/main/resources/static/
RUN mvn -B test package

FROM eclipse-temurin:17-jre
WORKDIR /app
RUN mkdir -p /app/data
COPY --from=backend /workspace/target/satellite-mission-planner-2.1.0.jar /app/app.jar
ENV SERVER_ADDRESS=0.0.0.0
EXPOSE 8080
VOLUME ["/app/data"]
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
