package com.smartdine.tables;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;

public interface DiningTableRepository extends JpaRepository<DiningTable, UUID> {

    List<DiningTable> findByRestaurantIdOrderByLabel(UUID restaurantId);

    Optional<DiningTable> findByIdAndRestaurantId(UUID id, UUID restaurantId);
    Optional<DiningTable> findByQrToken(String qrToken);
}
