package com.smartdine.tables;

import com.smartdine.security.AuthUser;
import com.smartdine.qr.QrCodeService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/owner/tables")
@Validated
public class TableController {

    private final DiningTableRepository repo;
    private final QrCodeService qrCodeService;
    private final String frontendUrl;

    public TableController(
            DiningTableRepository r,
            QrCodeService qr,
            @Value("${app.frontend-url:http://localhost:5173}") String frontendUrl) {
        repo = r;
        qrCodeService = qr;
        this.frontendUrl = frontendUrl;
    }

    @GetMapping
    public List<DiningTable> list(@AuthenticationPrincipal AuthUser u) {
        return repo.findByRestaurantIdOrderByLabel(u.restaurantId());
    }

    @GetMapping("/{id}")
    public DiningTable getById(
            @PathVariable UUID id,
            @AuthenticationPrincipal AuthUser u) {
        return repo.findByIdAndRestaurantId(id, u.restaurantId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Table not found"));
    }

    @PostMapping
    public DiningTable add(
            @AuthenticationPrincipal AuthUser u,
            @Valid @RequestBody TableRequest q) {
        var t = new DiningTable();
        t.setRestaurantId(u.restaurantId());
        t.setLabel(q.label().trim());
        t.setSeats(q.seats());
        return repo.save(t);
    }

    @PutMapping("/{id}")
    public DiningTable update(
            @PathVariable UUID id,
            @AuthenticationPrincipal AuthUser u,
            @Valid @RequestBody TableRequest q) {
        var t = repo.findByIdAndRestaurantId(id, u.restaurantId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Table not found"));
        t.setLabel(q.label().trim());
        t.setSeats(q.seats());
        return repo.save(t);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(
            @PathVariable UUID id,
            @AuthenticationPrincipal AuthUser u) {
        var t = repo.findByIdAndRestaurantId(id, u.restaurantId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Table not found"));
        repo.delete(t);
    }

    @GetMapping(value = "/{id}/qr", produces = MediaType.IMAGE_PNG_VALUE)
    public byte[] getTableQr(
            @PathVariable UUID id,
            @AuthenticationPrincipal AuthUser u) {
        var table = repo.findByIdAndRestaurantId(id, u.restaurantId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Table not found"));

        String publicUrl = frontendUrl + "/menu?table=" + table.getQrToken();
        return qrCodeService.generateQrCode(publicUrl);
    }

    @PostMapping(value = "/{id}/qr/regenerate", produces = MediaType.IMAGE_PNG_VALUE)
    public byte[] regenerateTableQr(
            @PathVariable UUID id,
            @AuthenticationPrincipal AuthUser u) {

        var table = repo.findByIdAndRestaurantId(id, u.restaurantId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Table not found"));

        table.regenerateQrToken();
        repo.save(table);

        String publicUrl = frontendUrl + "/menu?table=" + table.getQrToken();
        return qrCodeService.generateQrCode(publicUrl);
    }

    public record BulkTableRequest(
            @NotEmpty
            @Size(max = 100)
            List<@Valid TableRequest> tables
            ) {}

    @PostMapping("/bulk")
    public List<DiningTable> addMultiple(
            @AuthenticationPrincipal AuthUser u,
            @Valid @RequestBody BulkTableRequest request) {
        List<DiningTable> tables = request.tables().stream()
                .map(q -> {
                    var t = new DiningTable();
                    t.setRestaurantId(u.restaurantId());
                    t.setLabel(q.label().trim());
                    t.setSeats(q.seats());
                    return t;
                })
                .toList();
        return repo.saveAll(tables);
    }
}
