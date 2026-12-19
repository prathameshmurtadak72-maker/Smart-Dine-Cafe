package com.smartdine.users;

import com.smartdine.security.AuthUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Locale;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/owner/staff")
public class StaffController {
    private final UserRepository users;
    private final PasswordEncoder passwords;

    public StaffController(UserRepository users, PasswordEncoder passwords) {
        this.users = users;
        this.passwords = passwords;
    }

    @GetMapping
    public List<StaffResponse> list(@AuthenticationPrincipal AuthUser owner) {
        return users.findAllByRestaurantIdOrderByEmail(owner.restaurantId()).stream()
                .filter(user -> isStaffRole(user.getRole()))
                .map(StaffResponse::from).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public StaffResponse create(@AuthenticationPrincipal AuthUser owner,
                                @Valid @RequestBody CreateStaffRequest request) {
        requireStaffRole(request.role());
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        if (users.existsByEmail(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already registered");
        }
        User staff = new User();
        staff.setRestaurantId(owner.restaurantId());
        staff.setEmail(email);
        staff.setPasswordHash(passwords.encode(request.password()));
        staff.setRole(request.role());
        staff.setActive(true);
        return StaffResponse.from(users.save(staff));
    }

    @PutMapping("/{id}/role")
    public StaffResponse updateRole(@AuthenticationPrincipal AuthUser owner,
                                    @PathVariable UUID id,
                                    @Valid @RequestBody UpdateStaffRoleRequest request) {
        requireStaffRole(request.role());
        User staff = findStaff(owner.restaurantId(), id);
        if (staff.getRole() != request.role()) {
            staff.setRole(request.role());
            staff.setTokenVersion(staff.getTokenVersion() + 1);
        }
        return StaffResponse.from(users.save(staff));
    }

    @PutMapping("/{id}/password")
    public StaffResponse resetPassword(@AuthenticationPrincipal AuthUser owner,
                                       @PathVariable UUID id,
                                       @Valid @RequestBody ResetStaffPasswordRequest request) {
        User staff = findStaff(owner.restaurantId(), id);
        staff.setPasswordHash(passwords.encode(request.newPassword()));
        staff.setTokenVersion(staff.getTokenVersion() + 1);
        return StaffResponse.from(users.save(staff));
    }

    @PutMapping("/{id}/active")
    public StaffResponse updateActive(@AuthenticationPrincipal AuthUser owner,
                                      @PathVariable UUID id,
                                      @Valid @RequestBody UpdateStaffActiveRequest request) {
        User staff = findStaff(owner.restaurantId(), id);
        if (staff.isActive() != request.active()) {
            staff.setActive(request.active());
            staff.setTokenVersion(staff.getTokenVersion() + 1);
        }
        return StaffResponse.from(users.save(staff));
    }

    private User findStaff(UUID restaurantId, UUID id) {
        User staff = users.findByIdAndRestaurantId(id, restaurantId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Staff account not found"));
        if (staff.getRole() == Role.RESTAURANT_OWNER || staff.getRole() == Role.SUPER_ADMIN) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Owner accounts cannot be managed as staff");
        }
        return staff;
    }

    private static boolean isStaffRole(Role role) {
        return role == Role.MANAGER || role == Role.KITCHEN || role == Role.WAITER || role == Role.CASHIER;
    }

    private static void requireStaffRole(Role role) {
        if (!isStaffRole(role)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Only MANAGER, KITCHEN, WAITER or CASHIER roles can be assigned");
        }
    }

    public record CreateStaffRequest(@NotBlank @Email @Size(max = 160) String email,
                                     @NotBlank @Size(min = 8, max = 72) String password,
                                     @NotNull Role role) {}
    public record UpdateStaffRoleRequest(@NotNull Role role) {}
    public record UpdateStaffActiveRequest(boolean active) {}
    public record ResetStaffPasswordRequest(@NotBlank @Size(min = 8, max = 72) String newPassword) {}
    public record StaffResponse(UUID id, String email, Role role, boolean active) {
        static StaffResponse from(User user) {
            return new StaffResponse(user.getId(), user.getEmail(), user.getRole(), user.isActive());
        }
    }
}
