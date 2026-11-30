"""
Ten Realistic Synthetic Demonstration Incident Reports (Phase 6).

IMPORTANT:
  - These examples are SYNTHETIC demonstration records, NOT real-world ground truth.
  - They are kept completely separate from the OSHA training, validation, and test datasets.
  - Expected categories are provided only for demonstration comparison; actual predictions
    are always computed live by the trained supervised ML backend.
"""

SYNTHETIC_DEMO_EXAMPLES = [
    {
        "incident_code": "SYN-DEMO-001",
        "expected_classification": 1,
        "expected_label": "Potential SIF Precursor",
        "expected_category": "Caught-in/between incidents",
        "is_synthetic_demo": True,
        "narrative": (
            "An employee was performing maintenance on an elevated conveyor system when the "
            "equipment unexpectedly started moving. The worker was standing near an unprotected "
            "edge while attempting to inspect the machinery without lockout tagout applied."
        ),
    },
    {
        "incident_code": "SYN-DEMO-002",
        "expected_classification": 1,
        "expected_label": "Potential SIF Precursor",
        "expected_category": "Fall from height",
        "is_synthetic_demo": True,
        "narrative": (
            "A roofing technician lost balance while carrying shingles near an unguarded skylight "
            "and fell 18 feet through the roof opening onto a concrete warehouse floor, sustaining "
            "multiple rib fractures and head trauma."
        ),
    },
    {
        "incident_code": "SYN-DEMO-003",
        "expected_classification": 1,
        "expected_label": "Potential SIF Precursor",
        "expected_category": "Electrical hazards",
        "is_synthetic_demo": True,
        "narrative": (
            "An electrician was troubleshooting a 480 volt switchgear cabinet that had not been "
            "de-energized. An arc flash occurred when a metal wrench contacted an energized busbar, "
            "causing severe burns to both hands and face."
        ),
    },
    {
        "incident_code": "SYN-DEMO-004",
        "expected_classification": 1,
        "expected_label": "Potential SIF Precursor",
        "expected_category": "Heavy equipment incidents",
        "is_synthetic_demo": True,
        "narrative": (
            "A warehouse pedestrian walked into a blind aisle intersection and was struck by a "
            "reversing propane forklift carrying a pallet of steel coils, pinning the worker's "
            "lower leg against a storage rack."
        ),
    },
    {
        "incident_code": "SYN-DEMO-005",
        "expected_classification": 1,
        "expected_label": "Potential SIF Precursor",
        "expected_category": "Caught-in/between incidents",
        "is_synthetic_demo": True,
        "narrative": (
            "A machine operator reached past a bypassed light curtain to clear a jammed part "
            "inside a hydraulic stamping press. The ram cycled unexpectedly, resulting in partial "
            "amputation of three fingers on the right hand."
        ),
    },
    {
        "incident_code": "SYN-DEMO-006",
        "expected_classification": 1,
        "expected_label": "Potential SIF Precursor",
        "expected_category": "Hazardous energy exposure",
        "is_synthetic_demo": True,
        "narrative": (
            "Two pipefitters opened a pressurized steam flange believing the upstream valve was "
            "isolated. Superheated steam and hot condensate sprayed into the work area, causing "
            "second-degree thermal burns to the chest and arms."
        ),
    },
    {
        "incident_code": "SYN-DEMO-007",
        "expected_classification": 1,
        "expected_label": "Potential SIF Precursor",
        "expected_category": "Struck-by incidents",
        "is_synthetic_demo": True,
        "narrative": (
            "During crane rigging operations, a sling hook slipped while hoisting a 600 pound "
            "steel beam 14 feet above the assembly bay. The beam fell and struck a welder's "
            "shoulder and hard hat."
        ),
    },
    {
        "incident_code": "SYN-DEMO-008",
        "expected_classification": 0,
        "expected_label": "No Identified SIF Precursor",
        "expected_category": "Non-SIF / General Incident",
        "is_synthetic_demo": True,
        "narrative": (
            "An office clerk tripped over a loose floor mat in the main hallway while walking "
            "at normal pace to the break room, twisting her left ankle on the level tile floor. "
            "First aid ice pack was applied."
        ),
    },
    {
        "incident_code": "SYN-DEMO-009",
        "expected_classification": 0,
        "expected_label": "No Identified SIF Precursor",
        "expected_category": "Non-SIF / General Incident",
        "is_synthetic_demo": True,
        "narrative": (
            "A stockroom associate experienced sharp lower back pain while lifting a 35 pound "
            "cardboard box of printer paper from a waist-high shelf onto a hand cart."
        ),
    },
    {
        "incident_code": "SYN-DEMO-010",
        "expected_classification": 0,
        "expected_label": "No Identified SIF Precursor",
        "expected_category": "Non-SIF / General Incident",
        "is_synthetic_demo": True,
        "narrative": (
            "A groundskeeping worker was bitten on the forearm by a wasp while trimming hedges "
            "near the facility parking lot and experienced mild localized swelling."
        ),
    },
]

