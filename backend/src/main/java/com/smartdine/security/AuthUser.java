package com.smartdine.security;
import java.util.UUID;
public record AuthUser(UUID userId, UUID restaurantId) {}
