-- BPA-148 (Build Lead decision 11 Dec 2026, without the Product Owner's approval; ASSUMPTION): the project's Yard Construction, as the prototype's filter and "View by" show it
-- ("Fabrication & Erection", "Fabrication Engineering"). Stored text from the source, no CHECK, never computed. Nullable: a project that has none is "Not set".
ALTER TABLE bpa.project_info ADD COLUMN yard_construction text;
COMMENT ON COLUMN bpa.project_info.yard_construction IS 'Stored text from the source, no CHECK (ASSUMPTION, BPA-148): no STAR document names which system holds it; D365 F&O Project Management like the rest of project_info';
