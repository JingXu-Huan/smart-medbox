package io.github.jingxuhuan.medbox.device.infrastructure;

import static io.github.jingxuhuan.medbox.device.application.DemoCredentials.DEVICE;
import static io.github.jingxuhuan.medbox.device.application.DemoCredentials.SERVICE;
import static io.github.jingxuhuan.medbox.device.domain.MqttTopics.Kind.*;

import io.github.jingxuhuan.medbox.device.application.DemoCredentials;
import io.github.jingxuhuan.medbox.device.application.DemoIntakeService;
import io.github.jingxuhuan.medbox.device.domain.MqttTopics;
import jakarta.annotation.PreDestroy;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.eclipse.paho.mqttv5.client.IMqttMessageListener;
import org.eclipse.paho.mqttv5.client.MqttClient;
import org.eclipse.paho.mqttv5.client.MqttConnectionOptions;
import org.eclipse.paho.mqttv5.client.persist.MemoryPersistence;
import org.eclipse.paho.mqttv5.common.MqttException;
import org.eclipse.paho.mqttv5.common.MqttMessage;
import org.eclipse.paho.mqttv5.common.MqttSubscription;
import org.eclipse.paho.mqttv5.common.packet.MqttProperties;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@Profile("demo")
@EnableScheduling
class DemoMqttBridge {
  private final DemoCredentials credentials;
  private final DemoIntakeService service;
  private final String url;
  private MqttClient client;

  DemoMqttBridge(
      DemoCredentials credentials,
      DemoIntakeService service,
      @Value("${DEMO_MQTT_URL:tcp://127.0.0.1:1883}") String url) {
    this.credentials = credentials;
    this.service = service;
    this.url = url;
  }

  @Scheduled(fixedDelay = 500)
  synchronized void dispatch() {
    try {
      if (client == null || !client.isConnected()) connect();
      for (var item : service.dispatchable()) {
        var id = (UUID) item.get("id");
        var message =
            new MqttMessage(((String) item.get("payload")).getBytes(StandardCharsets.UTF_8));
        long ms =
            Duration.between(Instant.now(), ((Timestamp) item.get("expires_at")).toInstant())
                .toMillis();
        if (ms <= 0) continue;
        message.setQos(1);
        var properties = new MqttProperties();
        properties.setMessageExpiryInterval((ms + 999) / 1000);
        message.setProperties(properties);
        service.attempted(id);
        client.publish((String) item.get("topic"), message);
        service.brokerAccepted(id);
      }
    } catch (MqttException unavailable) {
      close();
      // Do not mark applied; the durable outbox retries within the command expiry.
    }
  }

  private void connect() throws MqttException {
    close();
    client = new MqttClient(url, SERVICE, new MemoryPersistence());
    client.setTimeToWait(3000);
    var options = new MqttConnectionOptions();
    options.setUserName(SERVICE);
    options.setPassword(credentials.servicePassword());
    options.setCleanStart(true);
    options.setConnectionTimeout(3);
    client.connect(options);
    for (var kind : new MqttTopics.Kind[] {ACK, INTAKE}) {
      var topic = MqttTopics.forDevice(DEVICE, kind);
      // Paho 1.2.5's single-topic listener overload recursively calls itself.
      var token =
          client.subscribe(
              new MqttSubscription[] {new MqttSubscription(topic, 1)},
              new IMqttMessageListener[] {
                (name, message) ->
                    service.receive(name, new String(message.getPayload(), StandardCharsets.UTF_8))
              });
      if (token.getGrantedQos().length != 1 || token.getGrantedQos()[0] != 1) {
        throw new MqttException(128);
      }
    }
  }

  @PreDestroy
  synchronized void close() {
    if (client == null) return;
    try {
      if (client.isConnected()) client.disconnectForcibly();
      client.close();
    } catch (MqttException ignored) {
      // Already disconnected.
    } finally {
      client = null;
    }
  }
}
