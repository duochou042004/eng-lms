package com.englms.dashboard.internal.web.tutor;

import static com.englms.shared.web.Audience.Kind.TUTOR;

import java.security.Principal;
import java.util.UUID;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;

import com.englms.dashboard.internal.app.Today;
import com.englms.dashboard.internal.app.TodayService;
import com.englms.shared.web.Audience;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** The tutor's Today page data (api-catalog.md "tutor: dashboard"; m3-schedule-design §8; FR-DASH-01). */
@RestController
@Audience(TUTOR)
@RequestMapping(path = "/api/v1/tutor/dashboard", produces = MediaType.APPLICATION_JSON_VALUE)
@Tag(name = "tutor: dashboard")
class TutorDashboardController {

	private final TodayService today;

	TutorDashboardController(TodayService today) {
		this.today = today;
	}

	@GetMapping("/today")
	@Operation(summary = "Today v1: the local date in the account's time zone, the summary line, today's lessons "
			+ "(all but RESCHEDULED) and the SCHEDULED lessons of the next 7 local days, by startsAt")
	@ApiResponse(responseCode = "200", description = "Today")
	Today today(Principal me) {
		return today.today(UUID.fromString(me.getName()));
	}

}
