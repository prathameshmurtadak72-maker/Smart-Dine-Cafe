package com.smartdine.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class PublicApiRateLimitFilterTest {

    @Test
    void allowsPublicRequestWithinLimit() throws Exception {
        PublicApiRateLimitService limiter = org.mockito.Mockito.mock(PublicApiRateLimitService.class);
        when(limiter.increment(anyString(), eq(Duration.ofSeconds(60)))).thenReturn(1L);
        PublicApiRateLimitFilter filter = new PublicApiRateLimitFilter(limiter, true, 2, 5, 60, false);
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/public/tables/token");
        MockHttpServletResponse response = new MockHttpServletResponse();
        AtomicBoolean continued = new AtomicBoolean();

        filter.doFilter(request, response, (req, res) -> continued.set(true));

        assertTrue(continued.get());
        assertEquals(200, response.getStatus());
    }

    @Test
    void rejectsExcessPublicOrderCreationWithRetryAfter() throws Exception {
        PublicApiRateLimitService limiter = org.mockito.Mockito.mock(PublicApiRateLimitService.class);
        when(limiter.increment(anyString(), eq(Duration.ofSeconds(60)))).thenReturn(2L);
        PublicApiRateLimitFilter filter = new PublicApiRateLimitFilter(limiter, true, 1, 5, 60, false);
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/v1/public/orders");
        MockHttpServletResponse response = new MockHttpServletResponse();
        AtomicBoolean continued = new AtomicBoolean();

        filter.doFilter(request, response, (req, res) -> continued.set(true));

        assertFalse(continued.get());
        assertEquals(429, response.getStatus());
        assertEquals("60", response.getHeader("Retry-After"));
        assertTrue(response.getContentAsString().contains("rate_limit_exceeded"));
    }

    @Test
    void returnsServiceUnavailableWhenRedisIsUnavailable() throws Exception {
        PublicApiRateLimitService limiter = org.mockito.Mockito.mock(PublicApiRateLimitService.class);
        when(limiter.increment(anyString(), eq(Duration.ofSeconds(60))))
                .thenThrow(new IllegalStateException("Redis unavailable"));
        PublicApiRateLimitFilter filter = new PublicApiRateLimitFilter(limiter, true, 10, 60, 60, false);
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/public/orders/history");
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter.doFilter(request, response, (req, res) -> {});

        assertEquals(503, response.getStatus());
        assertTrue(response.getContentAsString().contains("public_api_temporarily_unavailable"));
    }

    @Test
    void skipsProtectedRoutesAndDoesNotCallRedis() throws Exception {
        PublicApiRateLimitService limiter = org.mockito.Mockito.mock(PublicApiRateLimitService.class);
        PublicApiRateLimitFilter filter = new PublicApiRateLimitFilter(limiter, true, 10, 60, 60, false);
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/owner/orders");
        MockHttpServletResponse response = new MockHttpServletResponse();
        AtomicBoolean continued = new AtomicBoolean();

        filter.doFilter(request, response, (req, res) -> continued.set(true));

        assertTrue(continued.get());
        verify(limiter, never()).increment(anyString(), eq(Duration.ofSeconds(60)));
    }

    @Test
    void disabledRateLimitDoesNotCallRedis() throws Exception {
        PublicApiRateLimitService limiter = org.mockito.Mockito.mock(PublicApiRateLimitService.class);
        PublicApiRateLimitFilter filter = new PublicApiRateLimitFilter(limiter, false, 10, 60, 60, false);
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/v1/public/orders");
        MockHttpServletResponse response = new MockHttpServletResponse();
        AtomicBoolean continued = new AtomicBoolean();

        filter.doFilter(request, response, (req, res) -> continued.set(true));

        assertTrue(continued.get());
        verify(limiter, never()).increment(anyString(), eq(Duration.ofSeconds(60)));
    }
}
