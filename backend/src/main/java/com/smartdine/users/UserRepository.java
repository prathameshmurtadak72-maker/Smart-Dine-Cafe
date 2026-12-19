package com.smartdine.users;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;

public interface UserRepository extends JpaRepository<User, UUID> {
    Optional<User> findByEmail(String email);
    boolean existsByEmail(String email);
    Optional<User> findByIdAndRestaurantId(UUID id, UUID restaurantId);
    List<User> findAllByRestaurantIdOrderByEmail(UUID restaurantId);
}
