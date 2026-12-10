package com.inathai.inathai_backend;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.env.PropertiesPropertySourceLoader;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.core.env.PropertySource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.FileSystemResource;

class EnvConfigLoadingTest {

	@Test
	void envExampleParsesWithSpringPropertiesLoaderAndContainsExpectedKeys() throws Exception {
		Path envExamplePath = Files.exists(Path.of("..", ".env.example"))
				? Path.of("..", ".env.example")
				: Path.of(".env.example");
		assertThat(envExamplePath).exists();

		List<PropertySource<?>> sources = new PropertiesPropertySourceLoader()
				.load("env-example", new FileSystemResource(envExamplePath));
		assertThat(sources).isNotEmpty();

		PropertySource<?> envSource = sources.get(0);
		List<String> expectedKeys = List.of(
				"PORT",
				"DB_URL",
				"DB_USERNAME",
				"DB_PASSWORD",
				"SQL_INIT_MODE",
				"JPA_DDL_AUTO",
				"JPA_SHOW_SQL",
				"JWT_SECRET",
				"JWT_EXPIRATION_MS",
				"CORS_ALLOWED_ORIGINS",
				"APP_SEED_ENABLED",
				"APP_INVENTORY_LOW_STOCK_THRESHOLD",
				"APP_APPOINTMENT_CUTOFF_HOURS",
				"APP_APPOINTMENT_MAX_NO_SHOWS",
				"APP_WAITLIST_MAX_CAPACITY",
				"APP_WAITLIST_CLAIM_WINDOW_HOURS",
				"APP_WAITLIST_EXPIRATION_CHECK_MS",
				"APP_WAITLIST_EXPIRATION_INITIAL_DELAY_MS",
				"VITE_DEV_PORT",
				"VITE_API_PROXY_TARGET",
				"VITE_API_BASE_URL");

		for (String key : expectedKeys) {
			assertThat(envSource.containsProperty(key))
					.as("Expected .env.example to define %s", key)
					.isTrue();
		}

		assertThat(String.valueOf(envSource.getProperty("DB_PASSWORD"))).isBlank();
		assertThat(String.valueOf(envSource.getProperty("JWT_SECRET"))).isBlank();
	}

	@Test
	void applicationPropertiesImportsDotEnvAndHasNoHardcodedCredentials() throws Exception {
		ClassPathResource resource = new ClassPathResource("application.properties");
		assertThat(resource.exists()).isTrue();

		String content = resource.getContentAsString(StandardCharsets.UTF_8);
		assertThat(content)
				.contains("spring.config.import=optional:file:../.env[.properties],optional:file:.env[.properties]")
				.contains("${DB_URL:")
				.contains("${DB_USERNAME:root}")
				.contains("${DB_PASSWORD:}")
				.doesNotContain("123456");
	}

	@Test
	void springApplicationResolvesApplicationPropertiesFromImportedEnvFile(@TempDir Path tempDir) throws Exception {
		Path envFile = tempDir.resolve(".env");
		Files.writeString(envFile, String.join("\n",
				"PORT=9091",
				"DB_URL=jdbc:mysql://db.example:3306/custom_inathai",
				"DB_USERNAME=inathai_user",
				"DB_PASSWORD=super-secret-value",
				"JPA_SHOW_SQL=true",
				"JWT_SECRET=custom-test-signing-secret-32-bytes!",
				"APP_WAITLIST_EXPIRATION_CHECK_MS=120000"),
				StandardCharsets.UTF_8);

		String importLocation = "file:" + envFile.toAbsolutePath().toString().replace("\\", "/") + "[.properties]";

		try (ConfigurableApplicationContext context = new SpringApplicationBuilder(MinimalEnvConfig.class)
				.web(WebApplicationType.NONE)
				.properties(
						"spring.config.location=classpath:application.properties",
						"spring.config.import=" + importLocation)
				.run()) {
			Environment env = context.getEnvironment();
			assertThat(env.getProperty("server.port")).isEqualTo("9091");
			assertThat(env.getProperty("spring.datasource.url"))
					.isEqualTo("jdbc:mysql://db.example:3306/custom_inathai");
			assertThat(env.getProperty("spring.datasource.username")).isEqualTo("inathai_user");
			assertThat(env.getProperty("spring.datasource.password")).isEqualTo("super-secret-value");
			assertThat(env.getProperty("spring.jpa.show-sql")).isEqualTo("true");
			assertThat(env.getProperty("app.jwt.secret")).isEqualTo("custom-test-signing-secret-32-bytes!");
			assertThat(env.getProperty("app.waitlist.expiration-check-ms")).isEqualTo("120000");
		}
	}

	@Configuration
	static class MinimalEnvConfig {
	}
}
