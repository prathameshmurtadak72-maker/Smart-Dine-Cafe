package com.smartdine.menu;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;

public interface MenuCategoryRepository extends JpaRepository<MenuCategory, UUID> {

    List<MenuCategory> findByRestaurantIdOrderByDisplayOrderAscNameAsc(UUID restaurantId);

    Optional<MenuCategory> findByIdAndRestaurantId(UUID id, UUID restaurantId);

    List<MenuCategory> findByRestaurantIdAndActiveTrueOrderByDisplayOrderAscNameAsc(UUID restaurantId);
}
