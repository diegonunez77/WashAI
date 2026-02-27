"""
Data Import Module

Handles CSV/Excel import from existing CRMs that mobile detailing operators
commonly use. Each CRM has a pre-configured column mapping so the operator
can export from their old tool and import directly without manual mapping.

Supported CRM formats:
  - Mobile Tech RX (MTRX) — industry standard for auto detailing
  - Urable — popular mobile detailing platform
  - Jobber — field service management
  - Housecall Pro — field service platform
  - Square — payments + appointments
  - Generic CSV — auto-detects columns by header similarity
"""
