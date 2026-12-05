using System.Text.RegularExpressions;
using Backend.Data;
using Backend.Models;
using Backend.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Backend.Controllers;

[ApiController]
[Route("api/tickets")]
public class TicketsController : ControllerBase
{
  private readonly AppDbContext _db;
  private readonly AiPredictionService _ai;

  public TicketsController(AppDbContext db, AiPredictionService ai)
  {
    _db = db;
    _ai = ai;
  }

  [HttpPost("join")]
  public async Task<IActionResult> JoinQueue([FromBody] JoinTicketRequest request)
  {
    if (string.IsNullOrWhiteSpace(request.PatientName))
      return BadRequest(new { message = "Patient name is required." });

    await EnsureInitialTicketsAsync();

    var lab = await _db.Laboratories.FindAsync(request.LabId);
    if (lab is null) return NotFound(new { message = "Laboratory not found." });

    var prediction = await _ai.PredictWaitAsync(lab);

    var ticket = new QueueTicket
    {
      TicketNumber = lab.NextTicketNumber,
      PatientName = request.PatientName.Trim(),
      VisitType = string.IsNullOrWhiteSpace(request.VisitType) ? "New Consultation" : request.VisitType,
      LaboratoryId = lab.Id,
      Status = "Waiting",
      JoinedAt = DateTime.Now,
      InitialWaitingCount = lab.WaitingCount,
      InitialPredictedWaitMinutes = prediction.predicted_wait_minutes,
      Explanation = prediction.explanation
    };

    lab.WaitingCount += 1;
    lab.NextTicketNumber = ShiftTicket(lab.NextTicketNumber, 1);

    _db.QueueTickets.Add(ticket);
    await _db.SaveChangesAsync();

    return Ok(MapToDto(ticket, lab, prediction.patients_ahead, prediction.predicted_wait_minutes, prediction.estimated_turn_time));
  }

  [HttpGet("{ticketNumber}")]
  public async Task<IActionResult> TrackTicket(string ticketNumber)
  {
    await EnsureInitialTicketsAsync();

    var ticket = await _db.QueueTickets
        .Include(t => t.Laboratory)
        .FirstOrDefaultAsync(t => t.TicketNumber == ticketNumber && (t.Status == "Waiting" || t.Status == "Serving"));

    if (ticket?.Laboratory is null)
      return NotFound(new { message = "Active ticket not found." });

    if (ticket.Status == "Serving")
    {
      return Ok(MapToDto(ticket, ticket.Laboratory, 0, 0, DateTime.Now.ToString("hh:mm tt")));
    }

    int ahead = await _db.QueueTickets.CountAsync(t =>
        t.LaboratoryId == ticket.LaboratoryId && t.Status == "Waiting" && t.Id < ticket.Id);

    double remainingWait;
    if (ticket.InitialWaitingCount > 0 && ticket.InitialPredictedWaitMinutes > 0)
    {
      double slotMinutes = ticket.InitialPredictedWaitMinutes / (ticket.InitialWaitingCount + 1);
      remainingWait = Math.Round(slotMinutes * (ahead + 1), 1);
    }
    else
    {
      remainingWait = Math.Round((ahead + 1) * ticket.Laboratory.AvgServiceTimeMin, 1);
    }

    string turnTime = DateTime.Now.AddMinutes(remainingWait).ToString("hh:mm tt");
    string period = new[] { 11, 12, 13, 14, 17, 18, 19, 20 }.Contains(DateTime.Now.Hour)
        ? "peak hours"
        : "regular hours";

    ticket.Explanation = $"Estimated wait is ~{Math.Round(remainingWait)} mins at {ticket.Laboratory.Name} " +
                         $"with queue position #{ahead + 1} ({ahead} patient(s) ahead) during {period}.";

    return Ok(MapToDto(ticket, ticket.Laboratory, ahead, remainingWait, turnTime));
  }

  [HttpDelete("{ticketNumber}")]
  public async Task<IActionResult> LeaveQueue(string ticketNumber)
  {
    var ticket = await _db.QueueTickets
        .Include(t => t.Laboratory)
        .FirstOrDefaultAsync(t => t.TicketNumber == ticketNumber && (t.Status == "Waiting" || t.Status == "Serving"));

    if (ticket is null) return NotFound(new { message = "Active ticket not found." });

    ticket.Status = "Cancelled";
    if (ticket.Laboratory is not null)
    {
      ticket.Laboratory.WaitingCount = Math.Max(0, ticket.Laboratory.WaitingCount - 1);
    }

    await _db.SaveChangesAsync();
    return NoContent();
  }

  private async Task EnsureInitialTicketsAsync()
  {
    if (await _db.QueueTickets.AnyAsync()) return;

    var initialSeeds = new (string LabId, string Prefix, int StartNum, int Count)[]
    {
            ("clearview", "C-", 15, 1),
            ("harbor",    "H-", 19, 3),
            ("northstar", "N-", 25, 6),
            ("evergreen", "E-", 42, 8),
    };

    foreach (var seed in initialSeeds)
    {
      for (int i = 0; i < seed.Count; i++)
      {
        _db.QueueTickets.Add(new QueueTicket
        {
          TicketNumber = $"{seed.Prefix}{(seed.StartNum + i):D3}",
          PatientName = $"Walk-in Patient {i + 1}",
          VisitType = "New Consultation",
          LaboratoryId = seed.LabId,
          Status = "Waiting",
          JoinedAt = DateTime.Now.AddMinutes(-(seed.Count - i) * 5)
        });
      }
    }

    await _db.SaveChangesAsync();
  }

  private static ActiveTicketDto MapToDto(QueueTicket t, Laboratory lab, int ahead, double waitMins, string turnTime) => new()
  {
    ticketNumber = t.TicketNumber,
    patientName = t.PatientName,
    visitType = t.VisitType,
    laboratory = lab,
    joinedAt = t.JoinedAt,
    lastUpdated = DateTime.Now,
    initialWaitingCount = t.InitialWaitingCount,
    initialPredictedWaitMinutes = t.InitialPredictedWaitMinutes,
    patients_ahead = ahead,
    predicted_wait_minutes = waitMins,
    estimated_turn_time = turnTime,
    explanation = t.Explanation
  };

  private static string ShiftTicket(string ticket, int delta)
  {
    var match = Regex.Match(ticket, @"^(.*?)(\d+)$");
    if (!match.Success) return ticket;
    string prefix = match.Groups[1].Value;
    string digits = match.Groups[2].Value;
    int next = Math.Max(0, int.Parse(digits) + delta);
    return $"{prefix}{next.ToString().PadLeft(digits.Length, '0')}";
  }
}
