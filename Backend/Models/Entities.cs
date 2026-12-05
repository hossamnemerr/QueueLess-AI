namespace Backend.Models;

public class Laboratory
{
  public string Id { get; set; } = string.Empty;
  public string LabCode { get; set; } = string.Empty;
  public string Name { get; set; } = string.Empty;
  public string Area { get; set; } = string.Empty;
  public string Address { get; set; } = string.Empty;
  public int WaitingCount { get; set; }
  public string NowServingNumber { get; set; } = string.Empty;
  public string NextTicketNumber { get; set; } = string.Empty;
  public int ActiveDoctors { get; set; } = 1;
  public double AvgServiceTimeMin { get; set; }
  public string Hours { get; set; } = "8:30 AM–10:30 PM";
  public List<string> Services { get; set; } = new();
  public string Description { get; set; } = string.Empty;
}

public class QueueTicket
{
  public int Id { get; set; }
  public string TicketNumber { get; set; } = string.Empty;
  public string PatientName { get; set; } = string.Empty;
  public string VisitType { get; set; } = "New Consultation";
  public string LaboratoryId { get; set; } = string.Empty;
  public Laboratory? Laboratory { get; set; }
  public string Status { get; set; } = "Waiting"; // Waiting, Serving, Completed, Cancelled
  public DateTime JoinedAt { get; set; } = DateTime.UtcNow;
  public int InitialWaitingCount { get; set; }
  public double InitialPredictedWaitMinutes { get; set; }
  public string Explanation { get; set; } = string.Empty;
}

// --- DTOs للربط مع Angular و Python FastAPI ---
public record JoinTicketRequest(string LabId, string PatientName, string VisitType);

public record FastApiPredictRequest(string lab_id, int queue_length, int arrival_hour);

public class PredictionDto
{
  public int patients_ahead { get; set; }
  public double predicted_wait_minutes { get; set; }
  public string estimated_turn_time { get; set; } = string.Empty;
  public string explanation { get; set; } = string.Empty;
}

public class ActiveTicketDto : PredictionDto
{
  public string ticketNumber { get; set; } = string.Empty;
  public string patientName { get; set; } = string.Empty;
  public string visitType { get; set; } = string.Empty;
  public Laboratory laboratory { get; set; } = null!;
  public DateTime joinedAt { get; set; }
  public DateTime lastUpdated { get; set; }
  public int initialWaitingCount { get; set; }
  public double initialPredictedWaitMinutes { get; set; }
}
