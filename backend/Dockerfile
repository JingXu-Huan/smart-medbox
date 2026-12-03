FROM maven:3.9.11-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
COPY src ./src
RUN mvn -B -ntp package -DskipTests
FROM eclipse-temurin:21-jre-alpine
RUN addgroup -S medbox && adduser -S medbox -G medbox
WORKDIR /app
RUN mkdir -p /app/logs && chown medbox:medbox /app/logs && chmod 750 /app/logs
COPY --from=build /app/target/*.jar app.jar
USER medbox
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
