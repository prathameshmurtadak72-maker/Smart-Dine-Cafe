package com.smartdine.tables;

import com.smartdine.qr.QrCodeService;
import com.smartdine.security.AuthUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class TableControllerTest {

    private static final UUID RESTAURANT_ID = UUID.randomUUID();
    private static final UUID OTHER_RESTAURANT_ID = UUID.randomUUID();
    private static final UUID TABLE_ID = UUID.randomUUID();

    private DiningTableRepository repository;
    private QrCodeService qrCodeService;
    private TableController controller;
    private PublicTableController publicController;
    private final AuthUser owner = new AuthUser(UUID.randomUUID(), RESTAURANT_ID);

    @BeforeEach
    void setUp() {
        repository = mock(DiningTableRepository.class);
        qrCodeService = mock(QrCodeService.class);
        controller = new TableController(repository, qrCodeService, "https://cafe.example");
        publicController = new PublicTableController(repository);
        when(repository.save(any(DiningTable.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(repository.saveAll(any())).thenAnswer(invocation -> invocation.getArgument(0));
    }

    private DiningTable table(UUID restaurantId) {
        DiningTable table = new DiningTable();
        table.setId(TABLE_ID);
        table.setRestaurantId(restaurantId);
        table.setLabel("Table 1");
        table.setSeats(4);
        return table;
    }

    @Test
    void createsTableInsideAuthenticatedOwnersRestaurant() {
        DiningTable result = controller.add(owner, new TableRequest("  Table 1  ", 4));

        assertEquals(RESTAURANT_ID, result.getRestaurantId());
        assertEquals("Table 1", result.getLabel());
        assertEquals(4, result.getSeats());
        assertNotNull(result.getQrToken());
        verify(repository).save(any(DiningTable.class));
    }

    @Test
    void bulkCreatesTablesInsideAuthenticatedOwnersRestaurant() {
        var result = controller.addMultiple(owner, new TableController.BulkTableRequest(
                List.of(new TableRequest("Table 1", 2), new TableRequest("Table 2", 6))));

        assertEquals(2, result.size());
        assertTrue(result.stream().allMatch(t -> RESTAURANT_ID.equals(t.getRestaurantId())));
        assertEquals("Table 1", result.get(0).getLabel());
        assertEquals("Table 2", result.get(1).getLabel());
        verify(repository).saveAll(any());
    }

    @Test
    void listsOnlyAuthenticatedOwnersTables() {
        when(repository.findByRestaurantIdOrderByLabel(RESTAURANT_ID))
                .thenReturn(List.of(table(RESTAURANT_ID)));

        List<DiningTable> result = controller.list(owner);

        assertEquals(1, result.size());
        verify(repository).findByRestaurantIdOrderByLabel(RESTAURANT_ID);
    }

    @Test
    void readsTableOnlyWithinAuthenticatedOwnersRestaurant() {
        when(repository.findByIdAndRestaurantId(TABLE_ID, RESTAURANT_ID))
                .thenReturn(Optional.of(table(RESTAURANT_ID)));

        assertEquals("Table 1", controller.getById(TABLE_ID, owner).getLabel());
    }

    @Test
    void cannotReadAnotherRestaurantsTable() {
        when(repository.findByIdAndRestaurantId(TABLE_ID, RESTAURANT_ID))
                .thenReturn(Optional.empty());

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> controller.getById(TABLE_ID, owner));

        assertEquals(404, exception.getStatusCode().value());
        verify(repository, never()).findById(TABLE_ID);
    }

    @Test
    void cannotUpdateAnotherRestaurantsTable() {
        when(repository.findByIdAndRestaurantId(TABLE_ID, RESTAURANT_ID))
                .thenReturn(Optional.empty());

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> controller.update(TABLE_ID, owner, new TableRequest("Changed", 3)));

        assertEquals(404, exception.getStatusCode().value());
        verify(repository, never()).save(any(DiningTable.class));
    }

    @Test
    void cannotDeleteAnotherRestaurantsTable() {
        when(repository.findByIdAndRestaurantId(TABLE_ID, RESTAURANT_ID))
                .thenReturn(Optional.empty());

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> controller.delete(TABLE_ID, owner));

        assertEquals(404, exception.getStatusCode().value());
        verify(repository, never()).delete(any(DiningTable.class));
    }

    @Test
    void generatesQrOnlyForOwnersTable() {
        DiningTable ownedTable = table(RESTAURANT_ID);
        when(repository.findByIdAndRestaurantId(TABLE_ID, RESTAURANT_ID))
                .thenReturn(Optional.of(ownedTable));
        when(qrCodeService.generateQrCode(any())).thenReturn(new byte[]{1, 2, 3});

        byte[] result = controller.getTableQr(TABLE_ID, owner);

        assertArrayEquals(new byte[]{1, 2, 3}, result);
        verify(qrCodeService).generateQrCode("https://cafe.example/menu?table=" + ownedTable.getQrToken());
    }

    @Test
    void regeneratesQrTokenAndPersistsIt() {
        DiningTable ownedTable = table(RESTAURANT_ID);
        String oldToken = ownedTable.getQrToken();
        when(repository.findByIdAndRestaurantId(TABLE_ID, RESTAURANT_ID))
                .thenReturn(Optional.of(ownedTable));
        when(qrCodeService.generateQrCode(any())).thenReturn(new byte[]{4, 5});

        byte[] result = controller.regenerateTableQr(TABLE_ID, owner);

        assertFalse(oldToken.equals(ownedTable.getQrToken()));
        assertArrayEquals(new byte[]{4, 5}, result);
        verify(repository).save(ownedTable);
        verify(qrCodeService).generateQrCode("https://cafe.example/menu?table=" + ownedTable.getQrToken());
    }

    @Test
    void publicLookupReturnsOnlySafeTableDetailsForValidQrToken() {
        DiningTable publicTable = table(OTHER_RESTAURANT_ID);
        when(repository.findByQrToken("valid-token")).thenReturn(Optional.of(publicTable));

        PublicTableController.PublicTableDetails result =
                publicController.getPublicTable("valid-token");

        assertEquals(TABLE_ID, result.id());
        assertEquals("Table 1", result.label());
        assertEquals(4, result.seats());
    }

    @Test
    void publicLookupReturnsNotFoundForUnknownQrToken() {
        when(repository.findByQrToken("unknown-token")).thenReturn(Optional.empty());

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> publicController.getPublicTable("unknown-token"));

        assertEquals(404, exception.getStatusCode().value());
    }

    @Test
    void updatesOnlyAuthenticatedOwnersTable() {
        DiningTable ownedTable = table(RESTAURANT_ID);
        when(repository.findByIdAndRestaurantId(TABLE_ID, RESTAURANT_ID))
                .thenReturn(Optional.of(ownedTable));

        DiningTable result = controller.update(
                TABLE_ID, owner, new TableRequest("  Patio  ", 8));

        assertEquals("Patio", result.getLabel());
        assertEquals(8, result.getSeats());
        assertEquals(RESTAURANT_ID, result.getRestaurantId());
        verify(repository).save(ownedTable);
    }

    @Test
    void cannotRegenerateQrForAnotherRestaurantsTable() {
        when(repository.findByIdAndRestaurantId(TABLE_ID, RESTAURANT_ID))
                .thenReturn(Optional.empty());

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> controller.regenerateTableQr(TABLE_ID, owner));

        assertEquals(404, exception.getStatusCode().value());
        verify(repository, never()).save(any(DiningTable.class));
        verifyNoInteractions(qrCodeService);
    }

    @Test
    void cannotGenerateQrForAnotherRestaurantsTable() {
        when(repository.findByIdAndRestaurantId(TABLE_ID, RESTAURANT_ID))
                .thenReturn(Optional.empty());

        ResponseStatusException exception = assertThrows(
                ResponseStatusException.class,
                () -> controller.getTableQr(TABLE_ID, owner));

        assertEquals(404, exception.getStatusCode().value());
        verifyNoInteractions(qrCodeService);
    }

}
