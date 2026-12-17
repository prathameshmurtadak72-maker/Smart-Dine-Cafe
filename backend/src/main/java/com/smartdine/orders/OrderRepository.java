package com.smartdine.orders;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface OrderRepository extends JpaRepository<Order, UUID> {

    List<Order> findByRestaurantIdOrderByCreatedAtDesc(UUID restaurantId);

    Optional<Order> findByIdAndRestaurantId(UUID id, UUID restaurantId);

    List<Order> findByRestaurantIdAndCustomerKeyOrderByCreatedAtDesc(
        UUID restaurantId, UUID customerKey
    );

    @Query("""
        select o from Order o
        where o.restaurantId = :restaurantId
          and (
            lower(coalesce(o.customerName, '')) like lower(concat('%', :search, '%'))
            or coalesce(o.customerPhone, '') like concat('%', :search, '%')
          )
        order by o.createdAt desc
    """)
    List<Order> searchCustomers(
        @Param("restaurantId") UUID restaurantId,
        @Param("search") String search
    );
}