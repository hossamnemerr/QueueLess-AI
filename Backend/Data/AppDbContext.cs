using Backend.Models;
using Microsoft.EntityFrameworkCore;

namespace Backend.Data;

public class AppDbContext : DbContext
{
  public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

  public DbSet<Laboratory> Laboratories => Set<Laboratory>();
  public DbSet<QueueTicket> QueueTickets => Set<QueueTicket>();

  protected override void OnModelCreating(ModelBuilder modelBuilder)
  {
    modelBuilder.Entity<Laboratory>().HasData(
        new Laboratory
        {
          Id = "clearview",
          LabCode = "LAB_01",
          Name = "Clearview Clinical Lab",
          Area = "Eastside",
          Address = "98 Sunrise Street",
          WaitingCount = 1,
          NowServingNumber = "C-014",
          NextTicketNumber = "C-016",
          ActiveDoctors = 1,
          AvgServiceTimeMin = 10.7,
          Hours = "8:30 AM–10:30 PM",
          Services = ["Routine blood tests", "Thyroid panel", "Vitamin screening"],
          Description = "Modern diagnostic center offering quick walk-in sample collection with minimal waiting."
        },
        new Laboratory
        {
          Id = "harbor",
          LabCode = "LAB_02",
          Name = "Harbor Medical Lab",
          Area = "Riverside",
          Address = "42 Harbor Road",
          WaitingCount = 3,
          NowServingNumber = "H-018",
          NextTicketNumber = "H-022",
          ActiveDoctors = 1,
          AvgServiceTimeMin = 10.9,
          Hours = "8:30 AM–10:30 PM",
          Services = ["Complete blood count", "Glucose tests", "Allergy panel"],
          Description = "Accessible riverside laboratory focused on transparent first-come, first-served patient flow."
        },
        new Laboratory
        {
          Id = "northstar",
          LabCode = "LAB_03",
          Name = "Northstar Diagnostics",
          Area = "Central District",
          Address = "18 Oak Avenue",
          WaitingCount = 6,
          NowServingNumber = "N-024",
          NextTicketNumber = "N-031",
          ActiveDoctors = 1,
          AvgServiceTimeMin = 10.9,
          Hours = "8:30 AM–10:30 PM",
          Services = ["Routine blood tests", "Glucose tests", "Lipid profile"],
          Description = "A neighborhood medical laboratory for routine diagnostic testing."
        },
        new Laboratory
        {
          Id = "evergreen",
          LabCode = "LAB_04",
          Name = "Evergreen Pathology",
          Area = "West End",
          Address = "7 Cedar Lane",
          WaitingCount = 8,
          NowServingNumber = "E-041",
          NextTicketNumber = "E-050",
          ActiveDoctors = 1,
          AvgServiceTimeMin = 11.0,
          Hours = "8:30 AM–10:30 PM",
          Services = ["Pathology diagnostics", "Hormone assays", "Lipid profile"],
          Description = "Comprehensive clinical pathology facility with live virtual queue tracking."
        }
    );
  }
}
