package com.smartdine.orders;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import java.util.List;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PublicOrderControllerTest {
    @Test
    void trackingResponseIsNotCached() {
        OrderService service = mock(OrderService.class);
        UUID orderId = UUID.randomUUID();
        var expected = new PublicOrderTrackingResponse(orderId, 1001L, "Table 1",
                "PREPARING", null, null);
        when(service.getPublicOrderTracking(orderId, "qr-token")).thenReturn(expected);

        var response = new PublicOrderController(service).trackOrder(orderId, "qr-token");

        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertEquals("no-store", response.getHeaders().getCacheControl());
        assertSame(expected, response.getBody());
    }

    @Test
    void customerHistoryResponseIsNotCached() {
        OrderService service = mock(OrderService.class);
        UUID customerKey = UUID.randomUUID();
        when(service.getCustomerHistory("qr-token", customerKey)).thenReturn(List.of());

        var response = new PublicOrderController(service).customerHistory("qr-token", customerKey);

        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertEquals("no-store", response.getHeaders().getCacheControl());
        assertNotNull(response.getBody());
        assertTrue(response.getBody().isEmpty());
    }
}
