{Example: simplified oxidation of methane, ethane and SO2, and the radon tracer, see example.eqn}
#include atoms

#DEFVAR
    O1D      = O ;
    O        = O ;
    O3       = 3O ;
    OH       = O + H ;
    HO2      = H + 2O ;
    H2O2     = 2H + 2O ;
    NO       = N + O ;
    NO2      = N + 2O ;
    NO3      = N + 3O ;
    N2O5     = 2N + 5O ;
    HNO3     = H + N + 3O ;
    SO2      = S + 2O ;
    H2SO4    = 2H + S + 4O ;
    CO       = C + O ;
    CH4      = C + 4H ;
    CH3O2    = C + 3H + 2O ;
    CH3OOH   = C + 4H + 2O ;
    HCHO     = C + 2H + O ;
    C2H6     = 2C + 6H ;
    C2H5O2   = 2C + 5H + 2O ;
    CH3CHO   = 2C + 4H + O ;
    CH3CO3   = 2C + 3H + 3O ;
    PAN      = 2C + 3H + N + 5O ;
    RN222    = IGNORE ;   {radon-222}
    PB210    = IGNORE ;   {lead-210}

#DEFFIX
    H2O      = 2H + O ;
    H2       = 2H ;
    O2       = 2O ;
    CO2      = C + 2O ;
    M        = IGNORE ;   {any molecule of air}
    EMISSION   = IGNORE ;
    DEPOSITION = IGNORE ;
    TRANSPORT  = IGNORE ;
