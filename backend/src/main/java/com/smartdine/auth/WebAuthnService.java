package com.smartdine.auth;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartdine.security.JwtService;
import com.smartdine.users.User;
import com.smartdine.users.UserRepository;
import com.yubico.webauthn.*;
import com.yubico.webauthn.data.*;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class WebAuthnService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private final JdbcTemplate jdbc;
    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final JwtService jwt;
    private final ObjectMapper mapper;
    private final RelyingParty relyingParty;
    private final String rpId;

    public WebAuthnService(JdbcTemplate jdbc, UserRepository users, PasswordEncoder passwords,
            JwtService jwt, ObjectMapper mapper, WebAuthnCredentialRepository credentials,
            @Value("${app.webauthn.rp-id:localhost}") String rpId,
            @Value("${app.webauthn.rp-name:Smart Dine Cafe}") String rpName,
            @Value("${app.webauthn.origins:http://localhost:5177}") String origins) {
        this.jdbc = jdbc;
        this.users = users;
        this.passwords = passwords;
        this.jwt = jwt;
        this.mapper = mapper;
        this.rpId = rpId;
        Set<String> allowedOrigins = new HashSet<>();
        for (String origin : origins.split(",")) {
            if (!origin.isBlank()) allowedOrigins.add(origin.trim());
        }
        if (allowedOrigins.isEmpty()) throw new IllegalStateException("At least one WebAuthn origin must be configured.");
        this.relyingParty = RelyingParty.builder()
                .identity(RelyingPartyIdentity.builder().id(rpId).name(rpName).build())
                .credentialRepository(credentials)
                .origins(allowedOrigins)
                .allowUntrustedAttestation(true)
                .build();
    }

    @Transactional
    public Map<String, Object> registrationOptions(String email, String password) {
        User user = authenticatedUser(email, password);
        UserIdentity identity = UserIdentity.builder()
                .name(user.getEmail())
                .displayName(user.getEmail())
                .id(WebAuthnCredentialRepository.userHandle(user.getId()))
                .build();
        AuthenticatorSelectionCriteria selection = AuthenticatorSelectionCriteria.builder()
                .residentKey(ResidentKeyRequirement.REQUIRED)
                .authenticatorAttachment(AuthenticatorAttachment.PLATFORM)
                .userVerification(UserVerificationRequirement.REQUIRED)
                .build();
        PublicKeyCredentialCreationOptions options = relyingParty.startRegistration(
                StartRegistrationOptions.builder().user(identity).authenticatorSelection(selection).build());
        UUID challengeId = saveChallenge(user.getId(), "REGISTRATION",
                options.getChallenge().getBytes(), registrationRequestJson(options));
        try {
            return Map.of("challengeId", challengeId, "publicKey",
                    mapper.readTree(options.toCredentialsCreateJson()));
        } catch (Exception ex) {
            throw new IllegalStateException("Could not serialize passkey registration options.", ex);
        }
    }

    @Transactional
    public Map<String, Object> assertionOptions(String email) {
        String normalized = normalize(email);
        User user = users.findByEmail(normalized).filter(User::isActive)
                .orElseThrow(this::invalidCredentials);
        if (jdbc.queryForObject("SELECT COUNT(*) FROM webauthn_credentials WHERE user_id = ?",
                Integer.class, user.getId()) == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND,
                    "No passkey is registered for this account. Sign in with your password and add one first.");
        }
        AssertionRequest request = relyingParty.startAssertion(StartAssertionOptions.builder()
                .username(normalized).userVerification(UserVerificationRequirement.REQUIRED).build());
        UUID challengeId = saveChallenge(user.getId(), "AUTHENTICATION",
                request.getPublicKeyCredentialRequestOptions().getChallenge().getBytes(), assertionRequestJson(request));
        try {
            return Map.of("challengeId", challengeId, "publicKey",
                    mapper.readTree(request.toCredentialsGetJson()));
        } catch (Exception ex) {
            throw new IllegalStateException("Could not serialize passkey sign-in options.", ex);
        }
    }

    @Transactional(noRollbackFor = ResponseStatusException.class)
    public void finishRegistration(UUID challengeId, String email, String password, Map<String, Object> credential) {
        User user = authenticatedUser(email, password);
        Challenge challenge = consumeChallenge(challengeId, "REGISTRATION");
        if (!user.getId().equals(challenge.userId())) throw invalidCredentials();
        try {
            String responseJson = mapper.writeValueAsString(credential);
            PublicKeyCredential<AuthenticatorAttestationResponse, ClientRegistrationExtensionOutputs> response =
                    PublicKeyCredential.parseRegistrationResponseJson(responseJson);
            RegistrationResult result = relyingParty.finishRegistration(FinishRegistrationOptions.builder()
                    .request(PublicKeyCredentialCreationOptions.fromJson(challenge.requestJson()))
                    .response(response).build());
            if (!result.isUserVerified()) throw invalidCredentials();
            jdbc.update("INSERT INTO webauthn_credentials " +
                    "(id,user_id,credential_id,public_key_cose,signature_count,display_name) " +
                    "VALUES (?,?,?,?,?,?)",
                    UUID.randomUUID(), user.getId(), result.getKeyId().getId().getBytes(),
                    result.getPublicKeyCose().getBytes(), result.getSignatureCount(), "This device");
        } catch (ResponseStatusException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Passkey registration could not be verified. Please try again.");
        }
    }

    @Transactional(noRollbackFor = ResponseStatusException.class)
    public String finishAssertion(UUID challengeId, Map<String, Object> credential) {
        Challenge challenge = consumeChallenge(challengeId, "AUTHENTICATION");
        try {
            String responseJson = mapper.writeValueAsString(credential);
            PublicKeyCredential<AuthenticatorAssertionResponse, ClientAssertionExtensionOutputs> response =
                    PublicKeyCredential.parseAssertionResponseJson(responseJson);
            AssertionResult result = relyingParty.finishAssertion(FinishAssertionOptions.builder()
                    .request(AssertionRequest.fromJson(challenge.requestJson()))
                    .response(response).build());
            if (!result.isSuccess() || !result.isUserVerified()) throw invalidCredentials();
            User user = users.findByEmail(normalize(result.getUsername()))
                    .filter(User::isActive).orElseThrow(this::invalidCredentials);
            if (!user.getId().equals(challenge.userId())) throw invalidCredentials();
            jdbc.update("UPDATE webauthn_credentials SET signature_count = ?, last_used_at = CURRENT_TIMESTAMP " +
                    "WHERE credential_id = ? AND user_id = ?",
                    result.getSignatureCount(), result.getCredential().getCredentialId().getBytes(), user.getId());
            return jwt.issue(user);
        } catch (ResponseStatusException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,
                    "Passkey verification failed or the request expired.");
        }
    }

    private String registrationRequestJson(PublicKeyCredentialCreationOptions options) {
        try { return options.toJson(); }
        catch (Exception ex) { throw new IllegalStateException("Could not store passkey registration challenge.", ex); }
    }

    private String assertionRequestJson(AssertionRequest request) {
        try { return request.toJson(); }
        catch (Exception ex) { throw new IllegalStateException("Could not store passkey sign-in challenge.", ex); }
    }

    private User authenticatedUser(String email, String password) {
        return users.findByEmail(normalize(email)).filter(User::isActive)
                .filter(user -> passwords.matches(password, user.getPasswordHash()))
                .orElseThrow(this::invalidCredentials);
    }

    private UUID saveChallenge(UUID userId, String type, byte[] challenge, String requestJson) {
        UUID id = UUID.randomUUID();
        jdbc.update("DELETE FROM webauthn_challenges WHERE expires_at < CURRENT_TIMESTAMP");
        jdbc.update("INSERT INTO webauthn_challenges (id,user_id,ceremony_type,challenge,request_json,expires_at) " +
                "VALUES (?,?,?,?,?,CURRENT_TIMESTAMP + INTERVAL '5 minutes')",
                id, userId, type, challenge, requestJson);
        return id;
    }

    private Challenge consumeChallenge(UUID id, String expectedType) {
        if (id == null) throw invalidCredentials();
        List<Challenge> rows = jdbc.query("SELECT user_id, ceremony_type, request_json FROM webauthn_challenges " +
                "WHERE id = ? AND expires_at > CURRENT_TIMESTAMP FOR UPDATE",
                (rs, row) -> new Challenge(UUID.fromString(rs.getString("user_id")),
                        rs.getString("ceremony_type"), rs.getString("request_json")), id);
        if (rows.isEmpty() || !expectedType.equals(rows.get(0).type())) throw invalidCredentials();
        jdbc.update("DELETE FROM webauthn_challenges WHERE id = ?", id);
        return rows.get(0);
    }

    private String normalize(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }

    private ResponseStatusException invalidCredentials() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Passkey request is invalid or expired.");
    }

    private record Challenge(UUID userId, String type, String requestJson) {}
}