using System.Net.Http.Json;
using Backend.Models;

namespace Backend.Services;

public class AiPredictionService
{
  private readonly HttpClient _http;
  private static readonly int[] PeakHours = [11, 12, 13, 14, 17, 18, 19, 20];

  public AiPredictionService(HttpClient http)
  {
    _http = http;
    _http.BaseAddress = new Uri("http://127.0.0.1:8000");
    _http.Timeout = TimeSpan.FromSeconds(3);
  }

  public async Task<bool> CheckMlHealthAsync()
  {
    try
    {
      var res = await _http.GetAsync("/");
      return res.IsSuccessStatusCode;
    }
    catch
    {
      return false;
    }
  }

  public async Task<PredictionDto> PredictWaitAsync(Laboratory lab)
  {
    int currentHour = DateTime.Now.Hour;
    try
    {
      var payload = new FastApiPredictRequest(lab.LabCode, lab.WaitingCount + 1, currentHour);
      var response = await _http.PostAsJsonAsync("/predict", payload);

      if (response.IsSuccessStatusCode)
      {
        var mlResult = await response.Content.ReadFromJsonAsync<PredictionDto>();
        if (mlResult is not null)
        {
          mlResult.estimated_turn_time = DateTime.Now
              .AddMinutes(mlResult.predicted_wait_minutes)
              .ToString("hh:mm tt");
          return mlResult;
        }
      }
    }
    catch
    {
      // Fallback if Python server is offline
    }

    double rawWait = (lab.WaitingCount * lab.AvgServiceTimeMin) / Math.Max(1, lab.ActiveDoctors) + 2.5;
    double waitMinutes = Math.Round(rawWait, 1);
    int ahead = lab.WaitingCount;
    string period = PeakHours.Contains(currentHour) ? "peak hours" : "regular hours";

    return new PredictionDto
    {
      patients_ahead = ahead,
      predicted_wait_minutes = waitMinutes,
      estimated_turn_time = DateTime.Now.AddMinutes(waitMinutes).ToString("hh:mm tt"),
      explanation = $"Estimated wait is ~{Math.Round(waitMinutes)} mins at {lab.Name} with queue position #{ahead + 1} ({ahead} patient(s) ahead) during {period}."
    };
  }
}
