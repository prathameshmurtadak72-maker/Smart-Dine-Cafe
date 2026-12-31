package com.smartdine.auth;

import com.smartdine.users.User;
import com.smartdine.users.UserRepository;
import com.yubico.webauthn.CredentialRepository;
import com.yubico.webauthn.RegisteredCredential;
import com.yubico.webauthn.data.ByteArray;
import com.yubico.webauthn.data.PublicKeyCredentialDescriptor;
import com.yubico.webauthn.data.PublicKeyCredentialType;
import java.nio.ByteBuffer;
import java.util.HashSet;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class WebAuthnCredentialRepository implements CredentialRepository {
    private final JdbcTemplate jdbc;
    private final UserRepository users;

    public WebAuthnCredentialRepository(JdbcTemplate jdbc, UserRepository users) {
        this.jdbc = jdbc;
        this.users = users;
    }

    static ByteArray userHandle(UUID id) {
        return new ByteArray(ByteBuffer.allocate(16)
                .putLong(id.getMostSignificantBits()).putLong(id.getLeastSignificantBits()).array());
    }

    static UUID userId(ByteArray handle) {
        ByteBuffer buffer = ByteBuffer.wrap(handle.getBytes());
        return new UUID(buffer.getLong(), buffer.getLong());
    }

    @Override
    public Set<PublicKeyCredentialDescriptor> getCredentialIdsForUsername(String username) {
        Set<PublicKeyCredentialDescriptor> result = new HashSet<>();
        jdbc.query("SELECT c.credential_id FROM webauthn_credentials c " +
                "JOIN users u ON u.id = c.user_id WHERE lower(u.email) = lower(?)",
                (org.springframework.jdbc.core.RowCallbackHandler) rs -> result.add(PublicKeyCredentialDescriptor.builder()
                        .id(new ByteArray(rs.getBytes("credential_id")))
                        .type(PublicKeyCredentialType.PUBLIC_KEY).build()), username);
        return result;
    }

    @Override
    public Optional<ByteArray> getUserHandleForUsername(String username) {
        return users.findByEmail(username).map(u -> userHandle(u.getId()));
    }

    @Override
    public Optional<String> getUsernameForUserHandle(ByteArray handle) {
        try {
            return users.findById(userId(handle)).map(User::getEmail);
        } catch (RuntimeException ex) {
            return Optional.empty();
        }
    }

    @Override
    public Optional<RegisteredCredential> lookup(ByteArray credentialId, ByteArray handle) {
        UUID userId;
        try {
            userId = userId(handle);
        } catch (RuntimeException ex) {
            return Optional.empty();
        }
        return jdbc.query("SELECT credential_id, public_key_cose, signature_count FROM webauthn_credentials " +
                "WHERE credential_id = ? AND user_id = ?",
                (rs, row) -> RegisteredCredential.builder()
                        .credentialId(new ByteArray(rs.getBytes("credential_id")))
                        .userHandle(handle)
                        .publicKeyCose(new ByteArray(rs.getBytes("public_key_cose")))
                        .signatureCount(rs.getLong("signature_count"))
                        .build(), credentialId.getBytes(), userId).stream().findFirst();
    }

    @Override
    public Set<RegisteredCredential> lookupAll(ByteArray credentialId) {
        return jdbc.query("SELECT user_id, credential_id, public_key_cose, signature_count " +
                "FROM webauthn_credentials WHERE credential_id = ?",
                (rs, row) -> {
                    UUID owner = UUID.fromString(rs.getString("user_id"));
                    return RegisteredCredential.builder()
                            .credentialId(new ByteArray(rs.getBytes("credential_id")))
                            .userHandle(userHandle(owner))
                            .publicKeyCose(new ByteArray(rs.getBytes("public_key_cose")))
                            .signatureCount(rs.getLong("signature_count"))
                            .build();
                }, credentialId.getBytes()).stream()
                .collect(java.util.stream.Collectors.toSet());
    }
}