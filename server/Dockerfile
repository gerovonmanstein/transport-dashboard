# Build Stage
FROM eclipse-temurin:17-jdk-jammy AS build
WORKDIR /app
COPY pom.xml .
COPY src ./src
COPY kg-pipeline ./kg-pipeline 
# Copy local dependencies if any (kg-pipeline seems to be dependent)
# Because kg-pipeline is outside, we need to copy it from the context
# IMPORTANT: This expects the build context to be the project root, NOT the server directory
# OR we build server from its own directory and assume kg-pipeline is installed?
# Inspecting pom.xml again, server depends on kg-pipeline. 
# Best approach: Build everything in one go or use a multi-module build via root if possible. 
# But there is no root pom. 
# Let's assume we invoke docker build from 'server' but we need 'kg-pipeline'.
# A better way for these local sibling dependencies is to mount them or copy them.
# Docker build context limitation: cannot COPY ../kg-pipeline.
# Solution: We will define the build context as the PROJECT ROOT in docker-compose.
# So valid COPY command: COPY kg-pipeline ./kg-pipeline
# COPY server/pom.xml ./server/pom.xml
# This is getting complicated for a single Dockerfile inside /server.
# ALTERNATIVE: Build jar locally or use a proper root build.
# Let's adjust the plan: Dockerfile will be in project root or we simply copy everything.
# Let's try to put Dockerfile in server/ but run build from root.
# Actually, the best persistent way is to copy kg-pipeline into server logic during build or use standard way.
# Let's assume we run 'docker build -f server/Dockerfile .' from project root.

# Revised Dockerfile assuming context is project root
FROM maven:3.9.5-eclipse-temurin-17 AS build
WORKDIR /app

# Copy kg-pipeline first
COPY kg-pipeline/pom.xml kg-pipeline/
COPY kg-pipeline/src kg-pipeline/src
# Install kg-pipeline
RUN mvn -f kg-pipeline/pom.xml clean install -DskipTests

# Config server
COPY server/pom.xml server/
COPY server/src server/src
# Build server
RUN mvn -f server/pom.xml clean package -DskipTests

# Run Stage
FROM eclipse-temurin:17-jre-jammy
WORKDIR /app
COPY --from=build /app/server/target/server-*.jar server.jar

# Expose port
EXPOSE 8080

# Environment variables
ENV SPARQL_HOST=oxigraph

ENTRYPOINT ["java", "-jar", "server.jar"]
