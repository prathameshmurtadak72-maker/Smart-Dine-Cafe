package com.smartdine.orders;

import com.smartdine.menu.MenuCategory;
import com.smartdine.menu.MenuCategoryRepository;
import com.smartdine.menu.MenuItem;
import com.smartdine.menu.MenuItemRepository;
import com.smartdine.restaurants.Restaurant;
import com.smartdine.restaurants.RestaurantRepository;
import com.smartdine.tables.DiningTable;
import com.smartdine.tables.DiningTableRepository;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
public class OrderService {

    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final DiningTableRepository tableRepository;
    private final RestaurantRepository restaurantRepository;
    private final MenuItemRepository menuItemRepository;
    private final MenuCategoryRepository categoryRepository;

    public OrderService(
            OrderRepository orderRepository,
            OrderItemRepository orderItemRepository,
            DiningTableRepository tableRepository,
            RestaurantRepository restaurantRepository,
            MenuItemRepository menuItemRepository,
            MenuCategoryRepository categoryRepository) {

        this.orderRepository = orderRepository;
        this.orderItemRepository = orderItemRepository;
        this.tableRepository = tableRepository;
        this.restaurantRepository = restaurantRepository;
        this.menuItemRepository = menuItemRepository;
        this.categoryRepository = categoryRepository;
    }

    @Transactional
    public OrderResponse createOrder(CreateOrderRequest request) {

        DiningTable table = tableRepository.findByQrToken(request.qrToken())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Invalid QR code"));

        UUID restaurantId = table.getRestaurantId();

        Restaurant restaurant = restaurantRepository.findById(restaurantId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Restaurant not found"));

        if (!restaurant.isActive()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Restaurant is inactive");
        }
        if ("ONLINE".equals(request.paymentMethod())
                && (restaurant.getUpiId() == null || restaurant.getUpiId().isBlank())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Online payment is not configured by the restaurant yet.");
        }

        Order order = new Order();
        order.setRestaurantId(restaurantId);
        order.setTableId(table.getId());
        order.setStatus("PLACED");
        order.setCustomerNote(request.customerNote());
        order.setCustomerName(request.customerName());
        order.setCustomerPhone(request.customerPhone());
        order.setCustomerKey(request.customerKey());
        order.setPaymentMethod(request.paymentMethod());
        order.setPaymentStatus("UNPAID");

        BigDecimal subtotal = BigDecimal.ZERO;
        List<OrderItem> orderItems = new ArrayList<>();
        Set<UUID> requestedMenuItemIds = new HashSet<>();

        for (CreateOrderRequest.OrderLineRequest line : request.items()) {

            if (!requestedMenuItemIds.add(line.menuItemId())) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Duplicate menu items are not allowed in one order");
            }

            MenuItem menuItem = menuItemRepository
                    .findByIdAndRestaurantId(line.menuItemId(), restaurantId)
                    .orElseThrow(() -> new ResponseStatusException(
                            HttpStatus.NOT_FOUND, "Menu item not found"));

            if (!menuItem.isAvailable()) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        menuItem.getName() + " is currently unavailable");
            }

            MenuCategory category = categoryRepository
                    .findByIdAndRestaurantId(
                            menuItem.getCategoryId(), restaurantId)
                    .orElseThrow(() -> new ResponseStatusException(
                            HttpStatus.BAD_REQUEST,
                            "Menu category not found"));

            if (!category.isActive()) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "Menu category is inactive");
            }

            BigDecimal unitPrice = menuItem.getPrice();

            BigDecimal lineTotal = unitPrice.multiply(
                    BigDecimal.valueOf(line.quantity()));

            subtotal = subtotal.add(lineTotal);

            OrderItem item = new OrderItem();
            item.setOrderId(order.getId());
            item.setMenuItemId(menuItem.getId());
            item.setItemName(menuItem.getName());
            item.setUnitPrice(unitPrice);
            item.setQuantity(line.quantity());
            item.setLineTotal(lineTotal);

            orderItems.add(item);
        }

        BigDecimal taxRate = restaurant.isTaxEnabled() ? restaurant.getTaxRate() : BigDecimal.ZERO;
        if (taxRate == null) taxRate = BigDecimal.ZERO;
        BigDecimal taxAmount = subtotal.multiply(taxRate)
                .divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);
        order.setSubtotal(subtotal);
        order.setTaxRate(taxRate);
        order.setTaxAmount(taxAmount);
        order.setTotalAmount(subtotal.add(taxAmount));

        Order savedOrder = orderRepository.save(order);
        orderItemRepository.saveAll(orderItems);

        return toResponse(savedOrder, table.getLabel());
    }

    @Transactional(readOnly = true)
    public List<OrderResponse> getOwnerOrders(UUID restaurantId) {

        return orderRepository
                .findByRestaurantIdOrderByCreatedAtDesc(restaurantId)
                .stream()
                .map(order -> {
                    DiningTable table = tableRepository
                            .findByIdAndRestaurantId(
                                    order.getTableId(), restaurantId)
                            .orElse(null);

                    return toResponse(
                            order,
                            table != null ? table.getLabel() : "Unknown");
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public OrderResponse getOwnerOrder(UUID orderId, UUID restaurantId) {

        Order order = orderRepository
                .findByIdAndRestaurantId(orderId, restaurantId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Order not found"));

        DiningTable table = tableRepository
                .findByIdAndRestaurantId(order.getTableId(), restaurantId)
                .orElse(null);

        return toResponse(
                order,
                table != null ? table.getLabel() : "Unknown");
    }

    @Transactional
    public OrderResponse updateOrderStatus(
            UUID orderId,
            UUID restaurantId,
            String newStatus) {

        Order order = orderRepository
                .findByIdAndRestaurantId(orderId, restaurantId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Order not found"));

        String currentStatus = order.getStatus();

        boolean allowed = switch (currentStatus) {
            case "PLACED" ->
                    newStatus.equals("ACCEPTED")
                    || (newStatus.equals("CANCELLED")
                        && !"PAID".equals(order.getPaymentStatus()));

            case "ACCEPTED" ->
                    newStatus.equals("PREPARING")
                    || (newStatus.equals("CANCELLED")
                        && !"PAID".equals(order.getPaymentStatus()));

            case "PREPARING" ->
                    newStatus.equals("READY");

            case "READY" ->
                    newStatus.equals("SERVED");

            default -> false;
        };

        if (!allowed) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Invalid order status transition");
        }

        order.setStatus(newStatus);

        Order savedOrder = orderRepository.save(order);

        DiningTable table = tableRepository
                .findByIdAndRestaurantId(order.getTableId(), restaurantId)
                .orElse(null);

        return toResponse(
                savedOrder,
                table != null ? table.getLabel() : "Unknown");
    }

    @Transactional(readOnly = true)
    public PublicOrderTrackingResponse getPublicOrderTracking(
            UUID orderId, String qrToken) {

        DiningTable table = tableRepository.findByQrToken(qrToken)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Order tracking not found"));

        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Order tracking not found"));

        if (!order.getTableId().equals(table.getId())) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND, "Order tracking not found");
        }

        return new PublicOrderTrackingResponse(
                order.getId(),
                order.getOrderNumber(),
                table.getLabel(),
                order.getStatus(),
                order.getCreatedAt(),
                order.getUpdatedAt()
        );
    }
    @Transactional(readOnly = true)
    public List<PublicCustomerOrderHistoryResponse> getCustomerHistory(String qrToken, UUID customerKey) {
        DiningTable table = tableRepository.findByQrToken(qrToken)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Invalid QR code"));

        if (customerKey == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Customer key is required");
        }

        return orderRepository
                .findByRestaurantIdAndCustomerKeyOrderByCreatedAtDesc(
                        table.getRestaurantId(), customerKey)
                .stream()
                .map(order -> {
                    DiningTable orderTable = tableRepository
                            .findByIdAndRestaurantId(
                                    order.getTableId(), table.getRestaurantId())
                            .orElse(null);
                    OrderResponse response = toResponse(
                            order,
                            orderTable != null ? orderTable.getLabel() : "Unknown");
                    return new PublicCustomerOrderHistoryResponse(
                            response.id(),
                            response.orderNumber(),
                            response.tableId(),
                            response.tableLabel(),
                            response.status(),
                            response.subtotal(),
                            response.totalAmount(),
                            response.createdAt(),
                            response.items());
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public List<OrderResponse> searchOwnerCustomers(UUID restaurantId, String search) {
        if (search == null || search.isBlank()) {
            return List.of();
        }

        return orderRepository.searchCustomers(restaurantId, search.trim())
                .stream()
                .map(order -> {
                    DiningTable table = tableRepository
                            .findByIdAndRestaurantId(order.getTableId(), restaurantId)
                            .orElse(null);
                    return toResponse(
                            order, table != null ? table.getLabel() : "Unknown");
                })
                .toList();
    }


    @Transactional
    public OrderResponse updateOrderTax(UUID orderId, UUID restaurantId, BigDecimal taxRate) {
        if (taxRate == null || taxRate.compareTo(BigDecimal.ZERO) < 0
                || taxRate.compareTo(new BigDecimal("100")) > 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Tax percentage must be between 0 and 100");
        }
        Order order = orderRepository.findByIdAndRestaurantId(orderId, restaurantId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found"));
        if ("PAID".equals(order.getPaymentStatus()) || "CANCELLED".equals(order.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Tax cannot be changed after payment or cancellation");
        }
        BigDecimal normalizedRate = taxRate.setScale(2, RoundingMode.HALF_UP);
        BigDecimal taxAmount = order.getSubtotal().multiply(normalizedRate)
                .divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);
        order.setTaxRate(normalizedRate);
        order.setTaxAmount(taxAmount);
        order.setTotalAmount(order.getSubtotal().add(taxAmount));
        Order savedOrder = orderRepository.save(order);
        DiningTable table = tableRepository.findByIdAndRestaurantId(order.getTableId(), restaurantId).orElse(null);
        return toResponse(savedOrder, table != null ? table.getLabel() : "Unknown");
    }

    @Transactional
    public OrderResponse updatePaymentStatus(UUID orderId, UUID restaurantId, String paymentStatus) {
        if (!"PAID".equals(paymentStatus)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Only payment confirmation is supported");
        }
        Order order = orderRepository.findByIdAndRestaurantId(orderId, restaurantId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found"));
        if ("CANCELLED".equals(order.getStatus())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Payment cannot be confirmed for a cancelled order");
        }
        order.setPaymentStatus("PAID");
        Order savedOrder = orderRepository.save(order);
        DiningTable table = tableRepository.findByIdAndRestaurantId(order.getTableId(), restaurantId).orElse(null);
        return toResponse(savedOrder, table != null ? table.getLabel() : "Unknown");
    }

    private OrderResponse toResponse(Order order, String tableLabel) {

        List<OrderResponse.OrderItemResponse> items =
                orderItemRepository.findByOrderId(order.getId())
                        .stream()
                        .map(item -> new OrderResponse.OrderItemResponse(
                                item.getMenuItemId(),
                                item.getItemName(),
                                item.getUnitPrice(),
                                item.getQuantity(),
                                item.getLineTotal()))
                        .toList();

        return new OrderResponse(
                order.getId(),
                order.getOrderNumber(),
                order.getTableId(),
                tableLabel,
                order.getStatus(),
                order.getSubtotal(),
                order.getTaxRate(),
                order.getTaxAmount(),
                order.getTotalAmount(),
                order.getCustomerNote(),
                order.getCustomerName(),
                order.getCustomerPhone(),
                order.getPaymentMethod(),
                order.getPaymentStatus(),
                order.getCreatedAt(),
                items
        );
    }
}
