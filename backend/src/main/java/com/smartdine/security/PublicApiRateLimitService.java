package com.smartdine.security;

import java.time.Duration;
import java.util.List;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;

public class PublicApiRateLimitService {
    private static final DefaultRedisScript<Long> INCREMENT_SCRIPT = new DefaultRedisScript<>(
            "local current = redis.call('INCR', KEYS[1]); " +
            "if current == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]); end; " +
            "return current",
            Long.class);

    private final StringRedisTemplate redis;

    public PublicApiRateLimitService(StringRedisTemplate redis) {
        this.redis = redis;
    }

    public long increment(String key, Duration window) {
        if (redis == null) {
            throw new IllegalStateException("Redis client is not available.");
        }
        Long count = redis.execute(INCREMENT_SCRIPT, List.of(key),
                Long.toString(window.toMillis()));
        if (count == null || count < 1) {
            throw new IllegalStateException("Redis did not return a rate-limit counter.");
        }
        return count;
    }
}
