using System.Text.RegularExpressions;
using Backend.Data;
using Backend.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Backend.Controllers;

[ApiController]
[Route("api")]
public class LabsController : ControllerBase
{
  private readonly AppDbContext _db;
  private readonly AiPredictionService _ai;

  public LabsController(AppDbContext db, AiPredictionService ai)
  {
    _db = db;
    _ai = ai;
  }

  [HttpGet("health")]
  public async Task<IActionResult> Health()
  {
    bool mlConnected = await _ai.CheckMlHealthAsync();
    return Ok(new { apiOnline = true, mlConnected });
  }

  [HttpGet("labs")]
  public async Task<IActionResult> GetLabs()
  {
    var labs = await _db.Laboratories.OrderBy(l => l.LabCode).ToListAsync();
    return Ok(labs);
  }

  [HttpGet("labs/{id}")]
  public async Task<IActionResult> GetLabById(string id)
  {
    var lab = await _db.Laboratories.FindAsync(id);
    if (lab is null) return NotFound(new { message = "Laboratory not found." });

    var prediction = await _ai.PredictWaitAsync(lab);
    return Ok(new { laboratory = lab, prediction });
  }

  [HttpPost("labs/{id}/next")]
  public async Task<IActionResult> CallNextPatient(string id)
  {
    var lab = await _db.Laboratories.FindAsync(id);
    if (lab is null) return NotFound(new { message = "Laboratory not found." });

    var serving = await _db.QueueTickets
        .FirstOrDefaultAsync(t => t.LaboratoryId == id && t.Status == "Serving");
    if (serving is not null) serving.Status = "Completed";

    var next = await _db.QueueTickets
        .Where(t => t.LaboratoryId == id && t.Status == "Waiting")
        .OrderBy(t => t.Id)
        .FirstOrDefaultAsync();

    if (next is not null)
    {
      next.Status = "Serving";
      lab.NowServingNumber = next.TicketNumber;
    }
    else if (lab.WaitingCount > 0)
    {
      lab.NowServingNumber = ShiftTicket(lab.NowServingNumber, 1);
    }

    lab.WaitingCount = Math.Max(0, lab.WaitingCount - 1);
    await _db.SaveChangesAsync();
    return Ok(lab);
  }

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
