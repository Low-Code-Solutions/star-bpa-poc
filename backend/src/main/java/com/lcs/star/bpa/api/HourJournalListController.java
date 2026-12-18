package com.lcs.star.bpa.api;

import com.lcs.star.bpa.api.generated.HourJournalsApi;
import com.lcs.star.bpa.api.generated.model.HourJournalRow;
import com.lcs.star.bpa.persistence.HourJournalListRepository;
import com.lcs.star.bpa.scope.ProjectScope;
import java.util.ArrayList;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.RestController;

/**
 * {@code GET /api/v1/hour-journals} (BPA-148): the Hour Journal list of the PPC Team, one row per Work Pack with a Header, limited to the user's projects (ProjectScope). SecurityConfig lets only
 * ppc-team through (403 otherwise). Read only.
 */
@RestController
public class HourJournalListController implements HourJournalsApi {

    private final HourJournalListRepository journals;
    private final ProjectScope projectScope;

    public HourJournalListController(HourJournalListRepository journals, ProjectScope projectScope) {
        this.journals = journals;
        this.projectScope = projectScope;
    }

    @Override
    public ResponseEntity<List<HourJournalRow>> listHourJournals() {
        String user = SecurityContextHolder.getContext().getAuthentication().getName();
        List<HourJournalRow> rows = new ArrayList<>();
        for (HourJournalListRepository.Row r : journals.list(projectScope.projectsOf(user))) {
            rows.add(new HourJournalRow(r.workpackNumber(), r.projectRef(), r.estimatedManhours(), r.locked(), r.lineCount(), HourJournalRow.StatusEnum.fromValue(r.status())));
        }
        return ResponseEntity.ok(rows);
    }
}
